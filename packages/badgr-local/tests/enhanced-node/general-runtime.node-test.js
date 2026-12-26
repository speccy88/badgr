import {verifyGeneralModel,revalidateGeneralModelEvidence,generalQuantizationMatches} from '../../src/enhanced/general-model-identity.js';
import {CLOSED_BOOK_LAUNCHER_SHA} from '../../src/enhanced/general-isolation.js';
// SPDX-License-Identifier: Apache-2.0
// Synthetic adapter/archive unit tests only; no model inference or publication.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG_DIGEST,GENERAL_CASES,GENERAL_CONFIG} from '../../src/enhanced/general-intelligence.js';
import {validateGeneralMode,generalNativeLaunchArgs,verifyGeneralDefaults,balancedGeneralPlan,runGeneralBatch} from '../../src/enhanced/general-runtime.js';
import {validGeneralCohort,finalizeGeneralBatch,recoverGeneralCohort,generalPublicObservation} from '../../src/enhanced/general-archive.js';
import {stableHash} from '../../src/enhanced/store.js';
import {validateGeneralObservation,generalObservationDigest} from '../../../../public-leaderboard/general-intelligence-schema.mjs';
import {runScheduledWorkflow} from '../../src/enhanced/scheduled-workflow.js';
const alias='Synthetic Test Model',root=path.resolve('general-synthetic-fixture-not-real');
const config={contextTokens:4096,batchSize:256,microbatchSize:256,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16'};
const ref={catalogId:'catalog-fixture',variantId:'Synthetic/Model@'+ 'a'.repeat(40)+':Model-Q4_K_M',repository:'Synthetic/Model',quantization:'Q4_K_M',filename:'Model-Q4_K_M.gguf',sizeBytes:4096};
const candidate={generalModel:ref,id:'test',sha256:'a'.repeat(64),revision:'a'.repeat(40),modelPath:path.join(root,'model.gguf'),modelName:alias,backend:{kind:'llama.cpp-cuda',binary:path.join(root,'llama-server'),config:{}}};
const options={benchmarkMode:'general-intelligence',generalIntelligence:{batchId:'batch-1',batchCap:27},candidates:[candidate],benchmark:{contextTokens:4096,maxTokens:256,seed:47381},fitPolicy:'safe-fit',limits:{maxMemoryBytes:8*2**30}};
const settings={contextTokens:4096,maxTokens:256,seed:47381,fitPolicy:'safe-fit',maxMemoryBytes:8*2**30};
const help='--alias NAME\n--offline\n--parallel N\n--seed N\n--temp N\n--top-k N\n--top-p N\n--min-p N\n--repeat-penalty N\n--reasoning-budget N\n--no-cache-prompt\n--n-predict N';
const strict=['--device','CUDA0','--fit','off'];
const props={default_generation_settings:{n_ctx:4096,params:{seed:47381,temperature:0,top_k:40,top_p:1,min_p:0,repeat_penalty:1,n_predict:-1}},total_slots:1,model_alias:alias,model_path:candidate.modelPath,modalities:{audio:false,video:false,vision:false}};
const readback={alias,modelPath:candidate.modelPath,isolation:{exactNativeCommandVerified:true}};
const defaults=verifyGeneralDefaults(props,readback);
const files=[{path:'packages/badgr-local/src/enhanced/closed-book-launcher.py',sha256:CLOSED_BOOK_LAUNCHER_SHA,gitBlob:'c'.repeat(40)}];
const source={protocol:'verified-git-closure-v1',commit:'d'.repeat(40),files,closureDigest:stableHash(files)};
const variant={id:ref.variantId,repo:ref.repository,revision:candidate.revision,quantization:ref.quantization,format:'gguf',complete:true,gated:false,source:'huggingface',weightBytes:ref.sizeBytes,files:[{path:ref.filename,sizeBytes:ref.sizeBytes,sha256:candidate.sha256}],urls:['https://huggingface.co/'+ref.repository+'/resolve/'+candidate.revision+'/'+ref.filename]};
const catalog={id:ref.catalogId,kind:'catalog',at:'2026-12-24T12:00:00.000Z',payload:{variants:[variant]}};
const modelInput={candidate,info:{size:ref.sizeBytes},computedSha256:candidate.sha256,metadata:{complete:true,kv:{'general.file_type':15}},store:{get:id=>id===catalog.id?catalog:null}};
const modelProof=verifyGeneralModel(modelInput);
const manifest={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,configDigest:GENERAL_CONFIG_DIGEST,artifactSha256:candidate.sha256,revision:candidate.revision,model:modelProof.model,runtimeKind:'llama.cpp-cuda',engine:{executable:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',libraries:[{name:'libllama.so.1',sha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858'}]},hardware:{gpus:[{name:'Synthetic GPU',vendor:'NVIDIA',totalBytes:8*2**30,private:'omitted'}]},source:{closureDigest:source.closureDigest},defaults,launchConfig:config,isolation:{protocol:'linux-x64-seccomp-outbound-deny-v1',filterSha256:'343e6df508d2fd1e711a61986f6930315c199d0e05d6085a77c093609b9560e6',launcherSha256:CLOSED_BOOK_LAUNCHER_SHA},modelAlias:alias};
const provenance={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,effectiveConfigDigest:GENERAL_CONFIG_DIGEST,artifactSha256:candidate.sha256,runtimeIdentityDigest:stableHash({engine:manifest.engine,defaults,launchConfig:config}),sourceClosureDigest:source.closureDigest,executionIsolationDigest:stableHash(manifest.isolation),hardwareIdentityDigest:stableHash(manifest.hardware),runtimeKind:'llama.cpp-cuda',modelAlias:alias,directTextVerified:true,toolsDisabledVerified:true,externalNetworkDeniedVerified:true,independentTurnsVerified:true,watchdogArmed:true};
const cohort={identity:stableHash(manifest),manifest,provenance};
const answer=id=>JSON.stringify(Object.fromEntries(GENERAL_CASES.find(c=>c.id===id).criteria.map(r=>[r.key,r.value])));
const backend={generateGeneral:async id=>({actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:0,responseModel:alias,finishReason:'stop',text:answer(id),elapsedMs:12})};
test('exact publisher catalog, local SHA/size/header quantization, immutable evidence and no alias guess',()=>{
 assert.ok(generalQuantizationMatches('Q4_K_M',15));assert.ok(generalQuantizationMatches('UD-IQ1_M',31));assert.equal(generalQuantizationMatches('Q8_0',15),false);assert.equal(generalQuantizationMatches('Q4_K_M',1024),false);
 assert.equal(modelProof.model.repository,ref.repository);assert.equal(modelProof.model.quantization,ref.quantization);assert.equal(modelProof.model.ggufFileType,15);
 assert.ok(revalidateGeneralModelEvidence({store:modelInput.store,model:modelProof.model,evidence:modelProof.evidence}));
 for(const m of [{...modelInput,computedSha256:'f'.repeat(64)},{...modelInput,info:{size:4000}},{...modelInput,metadata:{complete:true,kv:{'general.file_type':7}}},{...modelInput,metadata:{complete:false,kv:{'general.file_type':15}}},{...modelInput,candidate:{...candidate,generalModel:{...ref,repository:'Other/Model'}}},{...modelInput,candidate:{...candidate,generalModel:{...ref,quantization:'Q8_0'}}},{...modelInput,store:{get:()=>null}},{...modelInput,store:{get:()=>({...catalog,payload:{variants:[{...variant,gated:true}]}})}},{...modelInput,store:{get:()=>({...catalog,payload:{variants:[{...variant,urls:['https://other.test/file']}]}})}}])assert.throws(()=>verifyGeneralModel(m));
 assert.throws(()=>revalidateGeneralModelEvidence({store:{get:()=>({...catalog,at:'2026-12-24T12:01:00.000Z'})},model:modelProof.model,evidence:modelProof.evidence}));
});
test('explicit native admission, fixed launch requirements and actual source-schema readback reject ambiguity',()=>{
 assert.ok(validateGeneralMode(options,[candidate],settings));assert.throws(()=>validateGeneralMode(options,[candidate],{...settings,maxMemoryBytes:9*2**30}));assert.throws(()=>validateGeneralMode(options,[{...candidate,generalModel:undefined}],settings));
 for(const altered of [{...options,allowDownloads:true},{...options,generalIntelligence:{batchCap:0,batchId:'x'}},{...options,generalIntelligence:{batchCap:5}},{...options,coverageOnly:true},{...options,benchmark:{...options.benchmark,sampling:{temperature:.7}}}])assert.throws(()=>validateGeneralMode(altered,[candidate],settings));
 for(const bad of [{threads:4},{flashAttention:'on'},{batchSize:1024}])assert.throws(()=>validateGeneralMode(options,[{...candidate,backend:{...candidate.backend,config:bad}}],settings));
 assert.ok(generalNativeLaunchArgs(help,strict,config).includes('--no-cache-prompt'));
 for(const flag of ['--offline','--alias','--reasoning-budget','--no-cache-prompt','--n-predict'])assert.throws(()=>generalNativeLaunchArgs(help.replace(flag,'--other'),strict,config));
 assert.throws(()=>generalNativeLaunchArgs(help,['--device','CUDA1','--fit','off'],config));
 assert.throws(()=>generalNativeLaunchArgs(help,strict,{...config,threads:4}));
 assert.equal(defaults.maxTokens,256); // props n_predict -1 is not the effective cap in pinned source
 assert.throws(()=>verifyGeneralDefaults({...props,total_slots:2},readback));
 assert.throws(()=>verifyGeneralDefaults({...props,model_alias:'other'},readback));
 assert.throws(()=>verifyGeneralDefaults(props,{...readback,isolation:{}}));
 assert.throws(()=>verifyGeneralDefaults({...props,default_generation_settings:{...props.default_generation_settings,params:{...props.default_generation_settings.params,temperature:.5}}},readback));
});
test('balanced 9-domain rounds and exact missing-case resume, wrong answers never replay',async()=>{
 const p=balancedGeneralPlan(alias);assert.equal(p.length,54);assert.equal(new Set(p.slice(0,9).map(x=>x.domain)).size,9);
 const first=await runGeneralBatch({backend:{generateGeneral:async id=>({...await backend.generateGeneral(id),text:'wrong'})},cohort,cap:9,remainingMs:()=>100000});
 assert.equal(first.attempts.length,9);assert.equal(first.complete,false);
 const next=await runGeneralBatch({backend,cohort,prior:first.attempts,cap:9,remainingMs:()=>100000});
 assert.ok(next.attempts.every(a=>!first.attempts.some(b=>b.caseId===a.caseId)));
 const denied=await runGeneralBatch({backend:{generateGeneral:async id=>({...await backend.generateGeneral(id),externalRequests:1})},cohort,cap:9,remainingMs:()=>100000});
 assert.equal(denied.attempts.length,1);assert.equal(denied.attempts[0].status,'inference-error');
 assert.deepEqual((await runGeneralBatch({backend,cohort,cap:9,remainingMs:()=>1000})).attempts,[]);
 const calls=await runGeneralBatch({backend:{generateGeneral:async id=>({...await backend.generateGeneral(id),finishReason:'tool_calls',returnedToolCalls:1})},cohort,cap:1,remainingMs:()=>100000});
 assert.equal(calls.attempts[0].status,'ok');assert.equal(calls.attempts[0].toolCalls,0);
});
test('General malformed native evidence is unmeasured, retryable only as missing work; malformed prior answers cannot skip cases',async()=>{
 const expected=balancedGeneralPlan(alias)[0].id;
 for(const update of [{returnedToolCalls:undefined},{returnedToolCalls:null},{returnedToolCalls:-1},{returnedToolCalls:'0'},{returnedToolCalls:1},{finishReason:'tool_calls',returnedToolCalls:0},{finishReason:'tool_calls',returnedToolCalls:1.5},{text:'é'.repeat(32769)}]){
  let calls=0; const bad=await runGeneralBatch({backend:{generateGeneral:async id=>{calls++;return {...await backend.generateGeneral(id),...update}}},cohort,cap:2,remainingMs:()=>100000});
  assert.equal(calls,1);assert.equal(bad.attempts[0].caseId,expected);assert.equal(bad.attempts[0].status,'inference-error');assert.equal(bad.complete,false);
  const store=makeStore();archiveBatch(store,bad.attempts);const recovered=recoverGeneralCohort({store,cohort});assert.equal(recovered.observed.length,0);assert.equal(recovered.scorecard.rating.fraction,null);
  const good=await runGeneralBatch({backend,cohort,prior:recovered.observed,cap:1,remainingMs:()=>100000});assert.equal(good.attempts[0].caseId,expected);assert.equal(good.attempts[0].status,'ok');
  const corrupt={...good.attempts[0],returnedToolCalls:undefined};const badStore=makeStore();assert.throws(()=>archiveBatch(badStore,[corrupt]),/Unverified General observation/);assert.throws(()=>recoverGeneralCohort({store:badStore,cohort}),/quarantined/);
  await assert.rejects(runGeneralBatch({backend:{generateGeneral:()=>{throw Error('must not call')}},cohort,prior:[corrupt],cap:1,remainingMs:()=>100000}),/Prior General observations/);
 }
});
const memorySafety={kind:'llama.cpp-cuda',ceilingBytes:8*2**30,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:2*2**30,peakGpuProcessBytes:2*2**30,peakSwapBytes:0,processSamples:5,minHostAvailableBytes:3*2**30,hostReserveBytes:2**30,minGpuFreeBytes:2**30,gpuReserveBytes:768*2**20,sampleIntervalMs:200,sampleTimeoutMs:1400,strictCudaEvidence:{state:'verified'},residency:'gpu-reported-full'};
function makeStore(){
 const map=new Map([[catalog.id,catalog]]);let id=0;
 return {get:k=>map.get(k),list:({payloadKind,offset=0,limit=100})=>[...map.values()].filter(r=>r.payload.kind===payloadKind).slice(offset,offset+limit),add(payload){const row={id:'row-'+(++id),kind:'plan',at:new Date(Date.parse('2026-12-24T13:00:00.000Z')+id*1000).toISOString(),payload};map.set(row.id,row);return row;}};
}
function archiveBatch(store,attempts,run='run1',guard=memorySafety){
 const common={scheduled:true,benchmarkMode:'general-intelligence',scheduleRunId:run,artifactId:'sha256:'+candidate.sha256};
 const refs=attempts.map(trial=>{const r=store.add({...common,kind:'general-attempt',cohortId:cohort.identity,trial});return {id:r.id,digest:stableHash(r)};});
 const b=store.add({...common,kind:'general-batch',cohort,modelEvidence:modelProof.evidence,sourceBefore:source,attempts:refs});
 const life=store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:guard,reportIds:[b.id]});
 const f=finalizeGeneralBatch({store,batchId:b.id,lifecycleId:life.id,sourceAfter:source});
 return store.add({...common,...f});
}
test('guard-finalized partial archive can resume exact cohort, no full rating or export until complete; sanitize observation',async()=>{
 assert.ok(validGeneralCohort(cohort));assert.equal(validGeneralCohort({...cohort,provenance:{...provenance,runtimeIdentityDigest:'1'.repeat(64)}}),false);
 const store=makeStore(),first=await runGeneralBatch({backend,cohort,cap:27,remainingMs:()=>100000});
 first.attempts[0].answer='wrong';
 archiveBatch(store,first.attempts);
 const partial=recoverGeneralCohort({store,cohort});assert.equal(partial.observed.length,27);assert.equal(partial.scorecard.rating.fraction,null);assert.throws(()=>generalPublicObservation({store,cohort}));
 const second=await runGeneralBatch({backend,cohort,prior:partial.observed,cap:27,remainingMs:()=>100000});
 archiveBatch(store,second.attempts,'run2');
 const full=recoverGeneralCohort({store,cohort});assert.equal(full.scorecard.complete,true);assert.equal(full.scorecard.strict.correct,53);assert.equal(full.scorecard.rating.fraction,106/108);
 const out=generalPublicObservation({store,cohort});assert.equal(out.model.repository,ref.repository);assert.equal(out.model.quantization,'Q4_K_M');assert.equal(out.model.ggufFileType,15);assert.equal(out.testEvidence.length,2);assert.equal(out.testedAt,out.testEvidence.at(-1).testedAt);assert.equal(out.testEvidence.reduce((n,e)=>n+e.measuredCases,0),54);assert.equal(out.kind,'general-intelligence-observation');assert.equal(out.closedBook.guardedSessions,2);assert.ok(!JSON.stringify(out).includes('omitted'));assert.ok(!JSON.stringify(out).includes('wrong'));assert.ok(!JSON.stringify(out).includes('row-'));assert.ok(validateGeneralObservation(out,{filename:generalObservationDigest(out)+'.json'}));
 assert.throws(()=>validateGeneralObservation({...out,rating:{kind:'semantic-criteria',fraction:1}}));assert.throws(()=>validateGeneralObservation({...out,cases:out.cases.slice(0,53)}));assert.throws(()=>validateGeneralObservation({...out,cases:out.cases.map((c,i)=>i?c:{...c,answer:'raw'})}));assert.throws(()=>validateGeneralObservation({...out,closedBook:{...out.closedBook,externalRequests:1}}));
 assert.throws(()=>validateGeneralObservation({...out,closedBook:{...out.closedBook,launcherSha256:'b'.repeat(64)}}));
 assert.throws(()=>validateGeneralObservation({...out,model:{...out.model,quantization:'Q8_0'}}));
 assert.throws(()=>validateGeneralObservation({...out,testedAt:'2026-12-25T00:00:00.000Z'}));
 assert.throws(()=>validateGeneralObservation({...out,testedAt:'2026-12-24T13:00:00-05:00'}));
 assert.throws(()=>validateGeneralObservation({...out,testEvidence:out.testEvidence.slice(0,1),testEvidenceDigest:stableHash(out.testEvidence.slice(0,1))}));
 const {caseId,caseHash,requestDigest}=first.attempts[0];archiveBatch(store,[{caseId,caseHash,requestDigest,status:'timeout'}],'unmeasured-later');
 const after=generalPublicObservation({store,cohort});assert.equal(after.testedAt,out.testedAt);assert.equal(after.closedBook.guardedSessions,3);assert.equal(after.testEvidenceDigest,out.testEvidenceDigest);
});
test('unsafe lifecycle, unfinalized actual responses and duplicate measured cases fail closed',async()=>{
 const first=await runGeneralBatch({backend,cohort,cap:1,remainingMs:()=>100000});
 const bad=makeStore();assert.throws(()=>archiveBatch(bad,first.attempts,'bad',{...memorySafety,peakSwapBytes:1}));
 assert.throws(()=>recoverGeneralCohort({store:bad,cohort}),/quarantined/);
 const duplicate=makeStore();archiveBatch(duplicate,first.attempts);archiveBatch(duplicate,first.attempts,'dup');
 assert.throws(()=>recoverGeneralCohort({store:duplicate,cohort}),/duplicate/);
});
test('scheduled dry run plans exclusive General without accessing artifact, launching runtime, tools or sandbox',async()=>{
 const noLaunch=()=>{throw Error('must not launch')};
 const dry=await runScheduledWorkflow({config:options,home:root,dryRun:true,preflight:noLaunch,backendFactory:noLaunch,sandboxFactory:noLaunch});
 assert.equal(dry.dryRun,true);assert.equal(dry.executed,0);
 await assert.rejects(runScheduledWorkflow({config:{...options,benchmarkMode:'agent'},home:root,dryRun:true}),/exclusive General/);
});

test('pure automatic dispatch planner respects existing selection, cutoff, local artifact and active cohort hold; completed cohort never reacquired',async()=>{
 const {planGeneralDispatch}=await import('../../src/enhanced/general-dispatch.js');
 const {lfm3CapabilityIdentity}=await import('../../src/enhanced/lfm3-capability.js');
 const runtimeCapability=lfm3CapabilityIdentity({version:'1.2.0-dev (build 13688, commit 29bf7a1b2)',executableSha256:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',librarySha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858'});
 const store=makeStore(),now=Date.parse('2026-12-24T13:00:00.000Z');
 const base={enabled:true,automaticSelectionVerified:true,selected:{id:candidate.id,model:alias,eligible:true,fit:{allowed:true},sha256:candidate.sha256,bytes:ref.sizeBytes,variant},catalogId:catalog.id,store,verifiedLocal:{file:candidate.modelPath,sha256:candidate.sha256,size:ref.sizeBytes,authorizedLocal:true},modelRoots:[root],runtimeBinary:candidate.backend.binary,runtimeCapability,hardware:{platform:'linux',architecture:'x64',gpus:[{vendor:'nvidia'}]},settings:{maxMemoryGiB:16,maxModelGiB:8},approvedUntil:'2026-12-24T13:30:00.000Z',nextBatchOrdinal:1,sourceClosureDigest:source.closureDigest,hardwareIdentityDigest:provenance.hardwareIdentityDigest,now,jobBudgetMs:900000};
 const initial=planGeneralDispatch(base);assert.equal(initial.state,'planned');assert.equal(initial.config.generalIntelligence.batchCap,9);assert.equal(initial.config.limits.maxMemoryBytes,8*2**30);assert.equal(initial.config.candidates[0].generalModel.repository,ref.repository);assert.equal(initial.retentionHold.artifactSha256,candidate.sha256);assert.ok(initial.retentionHold.persistBeforeDispatch);assert.equal(initial.config.benchmark.seed,GENERAL_CONFIG.seed);assert.equal(initial.noDownloads,true);
 for(const bad of [{enabled:false},{automaticSelectionVerified:false},{selected:{...base.selected,eligible:false}},{verifiedLocal:null},{verifiedLocal:{...base.verifiedLocal,sha256:'f'.repeat(64)}},{runtimeCapability:null},{hardware:{...base.hardware,platform:'darwin'}},{jobBudgetMs:1000},{approvedUntil:'2026-12-24T12:00:00.000Z'}])assert.notEqual(planGeneralDispatch({...base,...bad}).state,'planned');
 const first=await runGeneralBatch({backend,cohort,cap:9,remainingMs:()=>100000});
 archiveBatch(store,first.attempts);
 const resume=planGeneralDispatch({...base,activeCohortId:cohort.identity,nextBatchOrdinal:2});assert.equal(resume.state,'planned');assert.equal(resume.config.generalIntelligence.expectedCohortId,cohort.identity);assert.notEqual(initial.config.generalIntelligence.batchId,resume.config.generalIntelligence.batchId);assert.equal(resume.retentionHold.expectedCohortId,cohort.identity);
 const dry=await runScheduledWorkflow({config:resume.config,home:root,dryRun:true});assert.equal(dry.executed,0);
 assert.equal(planGeneralDispatch({...base,activeCohortId:cohort.identity,sourceClosureDigest:'f'.repeat(64)}).state,'deferred');
 assert.equal(planGeneralDispatch({...base,activeCohortId:'f'.repeat(64)}).state,'deferred');
 const rest=await runGeneralBatch({backend,cohort,prior:first.attempts,cap:45,remainingMs:()=>100000});
 archiveBatch(store,rest.attempts,'run2');
 const complete=planGeneralDispatch({...base,verifiedLocal:null,jobBudgetMs:0});assert.equal(complete.state,'skip-complete');assert.equal(complete.retentionHold,null);assert.equal(complete.retention,'release-general-hold');assert.equal(complete.noDownloads,true);assert.equal(complete.config,undefined);
 const quarantine=makeStore();quarantine.add({kind:'general-attempt',artifactId:'sha256:'+candidate.sha256,cohortId:cohort.identity,trial:first.attempts[0]});
 const blocked=planGeneralDispatch({...base,store:quarantine});assert.equal(blocked.state,'deferred');assert.match(blocked.reason,/quarantine/);assert.equal(blocked.retention,'release-general-hold');
});
