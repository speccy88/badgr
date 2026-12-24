// SPDX-License-Identifier: Apache-2.0
// Entirely synthetic archive unit tests. No model/native server or tool execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {stableHash,envelope} from '../../src/enhanced/store.js';
import {resolveRatingCohort,resolveDualCleanup,resolveDualTerminal,dualArchiveEvidenceVerifiers,DUAL_RESERVATION,dualRatingScope,dualPublisherDescriptor} from '../../src/enhanced/dual-rating-evidence.js';
import {GENERAL_PROTOCOL,GENERAL_PROTOCOL_DIGEST,GENERAL_CONFIG_DIGEST,GENERAL_CASES} from '../../src/enhanced/general-intelligence.js';
import {verifyGeneralDefaults,runGeneralBatch,balancedGeneralPlan} from '../../src/enhanced/general-runtime.js';
import {verifyGeneralModel,verifyGeneralDiscoveryReference} from '../../src/enhanced/general-model-identity.js';
import {CLOSED_BOOK_FILTER_SHA,CLOSED_BOOK_LAUNCHER_SHA} from '../../src/enhanced/general-isolation.js';
import {finalizeGeneralBatch} from '../../src/enhanced/general-archive.js';
import {coverageManifest,runCoverageBatch,hardwareProfile} from '../../src/enhanced/coverage-resume.js';
import {finalizeCoverageBatch} from '../../src/enhanced/coverage-finalization.js';
import {AGENTIC_PROTOCOL,buildAgenticCases} from '../../src/enhanced/agentic-rating.js';
import {DEFAULT_BUDGET} from '../../src/enhanced/fixtures/suites.js';
import {syntheticAgenticEvidence} from './fixtures/agentic-evidence.mjs';
const H='a'.repeat(64), REV='b'.repeat(40), ver='1.2.0-dev (build 13688, commit 29bf7a1b2)', kind='llama.cpp-cuda', GIB=2**30;
const h={source:'detected',platform:'linux',release:'fixture',architecture:'x64',cpu:{model:'Synthetic CPU',logicalCores:4},memory:{totalBytes:8*GIB,unified:false},gpus:[{name:'Synthetic GPU',vendor:'nvidia',totalBytes:8*GIB,unified:false,driverVersion:'fixture',pcieGeneration:2,pcieWidth:16}],runtimes:{[kind]:{version:ver}}}, hardware=hardwareProfile(h,kind);
const engine={executable:'0b413aa2f58476ade675fe524d03a276b85d9acd76a1876886f58f6de9569614',libraries:[{name:'libllama.so.1',sha256:'c4f8a1472d35e43cb66bf31fe910132d5765571045ce1c1301ee6ab3a42ab858'}]};
const files=['agent.js','runtime.js','scheduled-workflow.js','coverage-resume.js','domain-scorecard.js','professional-work.js','fixtures/suites.js','agentic-rating.js','agentic-rubric.js','fixtures/agentic-rating.js'],runnerHashes=Object.fromEntries(files.map(k=>[k,H]));
const sourceFiles=[...files.map(k=>({path:'packages/badgr-local/src/enhanced/'+k,sha256:H,gitBlob:REV})),{path:'packages/badgr-local/src/enhanced/closed-book-launcher.py',sha256:CLOSED_BOOK_LAUNCHER_SHA,gitBlob:REV},{path:'packages/badgr-local/src/enhanced/coverage-finalization.js',sha256:H,gitBlob:REV},{path:'package-lock.json',sha256:H,gitBlob:REV}];
const source={protocol:'verified-git-closure-v1',commit:REV,files:sourceFiles,closureDigest:stableHash(sourceFiles)};
const catalogRef={catalogId:'catalog-fixture',variantId:'Synthetic/Model@'+REV,repository:'Synthetic/Model',quantization:'Q4_K_M',filename:'Model-Q4_K_M.gguf',sizeBytes:4096};
const v={id:catalogRef.variantId,repo:catalogRef.repository,revision:REV,quantization:catalogRef.quantization,format:'gguf',complete:true,gated:false,source:'huggingface',weightBytes:catalogRef.sizeBytes,files:[{path:catalogRef.filename,sizeBytes:catalogRef.sizeBytes,sha256:H}],urls:['https://huggingface.co/'+catalogRef.repository+'/resolve/'+REV+'/'+catalogRef.filename]};
const catalog=envelope('catalog',{variants:[v]},{id:catalogRef.catalogId,at:'2026-12-24T12:00:00.000Z'}),alias='Synthetic Model';
const launch={contextTokens:4096,batchSize:256,microbatchSize:256,gpuLayers:10000,cacheTypeK:'f16',cacheTypeV:'f16'};
const defaults=verifyGeneralDefaults({default_generation_settings:{n_ctx:4096,params:{seed:47381,temperature:0,top_k:40,top_p:1,min_p:0,repeat_penalty:1}},total_slots:1,model_alias:alias,model_path:'/fixture/model.gguf',modalities:{audio:false,video:false,vision:false}},{alias,modelPath:'/fixture/model.gguf',isolation:{exactNativeCommandVerified:true}});
const sandbox={verified:true,adapter:'rootless-podman',imageId:'sha256:'+H,memoryMiB:256,cpus:1,maxPids:64};
const guard={kind,ceilingBytes:8*GIB,breach:null,cleanup:{attempted:true,confirmed:true},killRequested:false,swapoutDelta:0,devicePeakBytes:GIB,peakGpuProcessBytes:GIB,peakSwapBytes:0,processSamples:5,minHostAvailableBytes:3*GIB,hostReserveBytes:GIB,minGpuFreeBytes:2*GIB,gpuReserveBytes:768*2**20,sampleIntervalMs:200,sampleTimeoutMs:1400,strictCudaEvidence:{state:'verified'},residency:'gpu-reported-full'};
function makeStore(){
 const map=new Map([[catalog.id,catalog]]);let n=0;
 const rows=kind=>[...map.values()].filter(r=>r.payload.kind===kind);
 return {get:id=>map.get(id),map,list:({payloadKind,limit=100,offset=0})=>rows(payloadKind).slice(offset,offset+limit),listCoverageFinalizations:cohortId=>rows('coverage-finalization').filter(r=>r.payload.cohortId===cohortId),listCoverageBatches:cohortId=>rows('coverage-batch').filter(r=>r.payload.cohortId===cohortId),findCoverageLifecycle:scheduleRunId=>{const r=rows('scheduled-result').filter(r=>r.payload.scheduleRunId===scheduleRunId);return r.length===1?r[0]:null;},add(payload,kind='plan'){const id='row-'+(++n),row=envelope(kind,payload,{id,at:new Date(Date.parse('2026-12-24T13:00:00.000Z')+n*1000).toISOString()});map.set(id,row);return row;}}
}
const ref=r=>({id:r.id,digest:stableHash(r)});
function setup(store){
 const modelProof=verifyGeneralModel({store,candidate:{generalModel:catalogRef,revision:REV,sha256:H},info:{size:4096},computedSha256:H,metadata:{complete:true,kv:{'general.file_type':15}}});
 const m={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,configDigest:GENERAL_CONFIG_DIGEST,artifactSha256:H,revision:REV,model:modelProof.model,runtimeKind:kind,engine,hardware,source:{closureDigest:source.closureDigest},defaults,launchConfig:launch,isolation:{protocol:'linux-x64-seccomp-outbound-deny-v1',filterSha256:CLOSED_BOOK_FILTER_SHA,launcherSha256:CLOSED_BOOK_LAUNCHER_SHA},modelAlias:alias};
 const provenance={protocol:GENERAL_PROTOCOL,protocolDigest:GENERAL_PROTOCOL_DIGEST,effectiveConfigDigest:GENERAL_CONFIG_DIGEST,artifactSha256:H,runtimeIdentityDigest:stableHash({engine,defaults,launchConfig:launch}),sourceClosureDigest:source.closureDigest,executionIsolationDigest:stableHash(m.isolation),hardwareIdentityDigest:stableHash(hardware),runtimeKind:kind,modelAlias:alias,directTextVerified:true,toolsDisabledVerified:true,externalNetworkDeniedVerified:true,independentTurnsVerified:true,watchdogArmed:true};
 const general={identity:stableHash(m),manifest:m,provenance},agentic=coverageManifest({protocol:AGENTIC_PROTOCOL,artifactSha256:H,revision:REV,instance:H,engine:{...engine,version:ver,id:'llama.cpp'},hardware,launchConfig:launch,actualConfig:launch,args:['--model','/fixture/model.gguf','--device','CUDA0','--fit','off'],sandbox,budget:{...DEFAULT_BUDGET,context:4096},adapter:{kind:'llama.cpp',model:alias},runnerHashes,residency:'gpu-reported-full',runnerSourceProof:source});
 const am=agentic.manifest,lanes={general:{protocol:GENERAL_PROTOCOL,configDigest:GENERAL_CONFIG_DIGEST,runtimeDigest:provenance.runtimeIdentityDigest,expected:54},agentic:{protocol:AGENTIC_PROTOCOL,configDigest:stableHash({protocol:AGENTIC_PROTOCOL,caseFingerprints:am.caseFingerprints,budget:am.budget,adapter:am.adapter,sandbox:am.sandbox}),runtimeDigest:stableHash({engine:am.engine,launchConfig:am.launchConfig,actualConfig:am.actualConfig,args:am.args,residency:am.residency}),expected:54}};
 const descriptorDigest=stableHash(dualPublisherDescriptor(catalogRef,H,REV)),common={artifactSha:H,revision:REV,descriptorDigest,sourceDigest:stableHash(source),hardwareDigest:stableHash(hardware),lanes},scope=dualRatingScope(common);
 return {general,agentic,modelProof,lanes,common,scope};
}
function reserve(store,s,lane,i,expectedCohortId=null,batchCaseIds=null){
 const plan={...s.common,scope:s.scope,lane,configDigest:s.lanes[lane].configDigest,runtimeDigest:s.lanes[lane].runtimeDigest,catalogReference:catalogRef,catalogEvidence:verifyGeneralDiscoveryReference({store,reference:catalogRef,revision:REV,sha256:H}),expectedCohortId,batchOrdinal:i,batchCaseIds:batchCaseIds??(lane==='general'?balancedGeneralPlan(alias):buildAgenticCases()).slice((i-1)*27,i*27).map(c=>c.id)};
 const dispatchId=stableHash({lane,i});const row=store.add({kind:DUAL_RESERVATION,schema:1,dispatchId,plan});
 return {row,plan,dispatchId,planDigest:stableHash(plan)};
}
const commonRun=(lane,r,i)=>({scheduled:true,benchmarkMode:lane==='general'?'general-intelligence':'agent',scheduleRunId:lane+'-'+i,automationIdentity:r.dispatchId,artifactId:'sha256:'+H,model:alias,hardware:h});
async function generalBatch(store,s,i,prior=[],cap=27,runnerSource=source){
 const r=reserve(store,s,'general',i,prior.length?s.general.identity:null,balancedGeneralPlan(alias).filter(c=>!prior.some(t=>t.caseId===c.id)).slice(0,cap).map(c=>c.id)),common=commonRun('general',r,i),backend={generateGeneral:async id=>({actualInference:true,isolationVerified:true,toolCalls:0,externalRequests:0,returnedToolCalls:0,responseModel:alias,finishReason:'stop',text:JSON.stringify(Object.fromEntries(GENERAL_CASES.find(c=>c.id===id).criteria.map(o=>[o.key,o.value]))),elapsedMs:8})};
 const out=await runGeneralBatch({backend,cohort:s.general,prior,cap,remainingMs:()=>1000000}),attempts=out.attempts.map(trial=>ref(store.add({...common,kind:'general-attempt',cohortId:s.general.identity,trial})));
 const b=store.add({...common,kind:'general-batch',cohort:s.general,sourceBefore:runnerSource,modelEvidence:s.modelProof.evidence,attempts}),life=store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:guard,engineEvidence:{version:ver},reportIds:[b.id]});
 const final=store.add({...common,...finalizeGeneralBatch({store,batchId:b.id,lifecycleId:life.id,sourceAfter:runnerSource})});
 return {r,life,final,out};
}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function agenticBatch(store,s,i){
 const r=reserve(store,s,'agentic',i,i>1?s.agentic.cohortId:null),common=commonRun('agentic',r,i),m=s.agentic.manifest;
 const batch=await runCoverageBatch({identity:s.agentic,store,adapter:m.adapter,sandbox,batchCap:27,maxStudyMs:900000,record:(kind,p)=>store.add({...common,...p},kind).id,suite:async({cases})=>({results:cases.map(c=>({id:c.id,version:c.version,category:c.category,mode:c.mode,seed:c.seed,caseHash:hash(c),fixtureHash:hash(c.fixture),...(c.priorMessages?{priorMessagesHash:hash(c.priorMessages)}:{}),budget:{...DEFAULT_BUDGET,...c.budget,...m.budget},adapter:m.adapter.kind,model:alias,framework:'reference',frameworkVersion:null,isolation:sandbox,status:'model_failure',strictSuccess:false,functionalSuccess:false,elapsedSeconds:2,stats:{iterations:2,toolCalls:2},...syntheticAgenticEvidence(c,2)}))})});
 const b=store.add({...common,...batch}),life=store.add({...common,kind:'scheduled-result',completed:true,failure:null,memorySafety:guard,engineEvidence:{version:ver},reportIds:[b.id]});
 const final=store.add({...common,...await finalizeCoverageBatch({store,batchId:b.id,lifecycleId:life.id,verifySource:async()=>source})});
 return {r,life,final,batch};
}
const settlements=rows=>rows.map(x=>({dispatchId:x.r.dispatchId,proof:ref(x.life)}));
function expectTerminal(s,lane,rows,complete=true){
 return {artifactSha:H,revision:REV,scope:s.scope,sourceDigest:stableHash(source),hardwareDigest:stableHash(hardware),lane,protocol:s.lanes[lane].protocol,configDigest:s.lanes[lane].configDigest,runtimeDigest:s.lanes[lane].runtimeDigest,disposition:complete?'complete':'cutoff-incomplete',cohortId:lane==='general'?s.general.identity:s.agentic.cohortId,measuredCases:complete?54:27,settlements:settlements(rows)};
}
test('General exact archive independently rederives partial then complete 54, cleanup and terminal projection',async()=>{
 const store=makeStore(),s=setup(store),a=await generalBatch(store,s,1);
 assert.equal(resolveRatingCohort({store,lane:'general',cohortId:s.general.identity}).measuredCases,27);
 const cutoff=expectTerminal(s,'general',[a],false);assert.deepEqual(resolveDualTerminal(a.final,cutoff,store),cutoff);
 assert.throws(()=>resolveDualTerminal(a.final,{...cutoff,disposition:'complete',measuredCases:54},store),/disposition/);
 const b=await generalBatch(store,s,2,a.out.attempts),full=resolveRatingCohort({store,lane:'general',cohortId:s.general.identity});
 assert.equal(full.complete,true);assert.equal(full.measuredCases,54);
 assert.equal(resolveDualCleanup(a.life,null,store).planDigest,a.r.planDigest);
 const e=expectTerminal(s,'general',[a,b]);assert.deepEqual(resolveDualTerminal(b.final,e,store),e);
 assert.equal(resolveDualTerminal(b.final,{...e,measuredCases:1},store).measuredCases,54); // never echoes claimed count
 assert.throws(()=>resolveDualTerminal(b.final,{...e,settlements:[e.settlements[0]]},store),/settlements/);
 assert.throws(()=>resolveDualTerminal(b.final,{...e,settlements:[e.settlements[0],e.settlements[0]]},store),/Repeated/);
 assert.throws(()=>resolveDualTerminal(b.final,{...e,settlements:e.settlements.map(x=>({...x,proof:{...x.proof,digest:H}}))},store),/changed/);
 assert.throws(()=>resolveDualTerminal(b.final,{...e,disposition:'quarantined'},store),/No verified terminal/);
});
test('Agentic independently replays exact guarded reference rubric and finalization chain, distinct complete scope',async()=>{
 const store=makeStore(),s=setup(store),a=await agenticBatch(store,s,1),b=await agenticBatch(store,s,2);
 const v=resolveRatingCohort({store,lane:'agentic',cohortId:s.agentic.cohortId});assert.equal(v.complete,true);assert.equal(v.measuredCases,54);assert.notEqual(v.cohortId,s.general.identity);
 const e=expectTerminal(s,'agentic',[a,b]);assert.deepEqual(resolveDualTerminal(b.final,e,store),e);
 assert.throws(()=>resolveRatingCohort({store,lane:'general',cohortId:v.cohortId}),/General cohort/);
 assert.throws(()=>resolveDualTerminal(b.final,{...e,lane:'general'},store),/native finalization/);
 const rec=store.get(b.final.payload.trials[0].trialId);rec.payload.trial.agenticRubric.earned=4;
 assert.throws(()=>resolveRatingCohort({store,lane:'agentic',cohortId:v.cohortId}),/finalized trial/);
});
test('missing or tampered reservation/catalog, source/lifecycle mismatch and legacy unbound evidence fail closed',async()=>{
 const store=makeStore(),s=setup(store),a=await generalBatch(store,s,1);
 store.map.delete(a.r.row.id);assert.throws(()=>resolveDualCleanup(a.life,null,store),/reservation/);store.map.set(a.r.row.id,a.r.row);
 const p=a.r.row.payload.plan;p.scope=H;assert.throws(()=>resolveDualCleanup(a.life,null,store),/scope/);p.scope=s.scope;
 const origLanes=p.lanes,origRuntime=p.runtimeDigest;p.lanes={...origLanes,general:{...origLanes.general,runtimeDigest:H}};p.runtimeDigest=H;p.scope=dualRatingScope(p);assert.throws(()=>resolveDualCleanup(a.life,null,store),/native cohort mismatch/);p.lanes=origLanes;p.runtimeDigest=origRuntime;p.scope=s.scope;
 const old=p.catalogEvidence;p.catalogEvidence={...old,catalogDigest:H};assert.throws(()=>resolveDualCleanup(a.life,null,store),/Publisher/);p.catalogEvidence=old;
 const oldLife=a.life.payload.automationIdentity;a.life.payload.automationIdentity=null;assert.throws(()=>resolveDualCleanup(a.life,null,store),/linked/);a.life.payload.automationIdentity=oldLife;
 const dupe=store.add(a.r.row.payload);assert.throws(()=>resolveDualCleanup(a.life,null,store),/ambiguous/);store.map.delete(dupe.id);
 const unfinalized=store.add({...commonRun('general',a.r,9),kind:'general-attempt',cohortId:s.general.identity,trial:a.out.attempts[0]});
 assert.throws(()=>resolveRatingCohort({store,lane:'general',cohortId:s.general.identity}),/quarantined/);store.map.delete(unfinalized.id);
 assert.throws(()=>dualArchiveEvidenceVerifiers.selection({}, {eligible:true},store),/code-owned dual selection/);
 assert.throws(()=>resolveDualTerminal(a.final,{...expectTerminal(s,'general',[a],false),disposition:'ineligible'},store),/No verified terminal/);
});
test('scope derives both lane identities and publisher; mismatch cannot be an exact shared hold',()=>{
 const s=setup(makeStore());assert.notEqual(dualRatingScope({...s.common,descriptorDigest:H}),s.scope);
 assert.notEqual(dualRatingScope({...s.common,lanes:{...s.lanes,agentic:{...s.lanes.agentic,runtimeDigest:H}}}),s.scope);
 assert.throws(()=>dualRatingScope({...s.common,lanes:{...s.lanes,general:{...s.lanes.general,configDigest:s.lanes.agentic.configDigest}}}),/scope inputs/);
});

test('same closure bytes with changed runner commit cannot complete the dual General cohort',async()=>{
 const store=makeStore(),s=setup(store),a=await generalBatch(store,s,1);
 const other={...source,commit:'d'.repeat(40)};await generalBatch(store,s,2,a.out.attempts,27,other);
 assert.throws(()=>resolveRatingCohort({store,lane:'general',cohortId:s.general.identity}),/runner commit drift/);
});
