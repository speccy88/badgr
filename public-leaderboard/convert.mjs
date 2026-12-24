// Explicit private-to-public reduction. Never uploads, publishes, or modifies the source archive.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {verifyPrivateCoverageArchive} from './coverage-audit.mjs';
import {canonicalRecordedAt,validateDateMetadata} from './dates.mjs';
import {architectureMetadataFromArchive} from '../packages/badgr-local/src/enhanced/architecture-evidence.js';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {SCHEMA_VERSION,stableHash,contributionDigest,protocolDigest,normalizeDevice,normalizeRuntimeVersion,validateContribution,validateDomainScorecard} from './schema.mjs';
const HASH=/^sha256:([a-f0-9]{64})$/i;
const assert=(ok,message)=>{if(!ok)throw Error(message);};
const n=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const integer=v=>Number.isSafeInteger(v)?v:null;
const median=x=>n(x?.median);
function matchedHardware(h,kind){
 const ram=integer(h?.memory?.totalBytes);
 if(kind==='llama.cpp-cuda'){
  const gpu=(h?.gpus??[]).filter(x=>x.vendor==='nvidia'&&x.unified!==true);
  assert(gpu.length===1,'Exactly one dedicated NVIDIA GPU required');
  return {kind:'dedicated-gpu',platform:h.platform,architecture:h.architecture,device:normalizeDevice(gpu[0].name),deviceMemoryBytes:integer(gpu[0].totalBytes),systemMemoryBytes:ram};
 }
 if(kind==='llama.cpp-metal'){
  assert(h?.platform==='darwin'&&h?.memory?.unified===true,'Apple unified-memory evidence missing');
  return {kind:'unified-memory',platform:h.platform,architecture:h.architecture,device:normalizeDevice(h.cpu?.model),deviceMemoryBytes:ram,systemMemoryBytes:ram};
 }
 assert(kind==='llama.cpp-cpu'&&h?.platform==='linux','Unsupported guarded runtime');
 return {kind:'cpu',platform:h.platform,architecture:h.architecture,device:normalizeDevice(h.cpu?.model),deviceMemoryBytes:ram,systemMemoryBytes:ram};
}
const flash=v=>v===true?'on':v===false?'off':v??null;
function normalizeRuntime(guard,profile,hardware){
 const c=profile.launchConfig??{},kind=profile.runtimeKind;
 assert(guard.memorySafety.kind===kind,'Profile runtime does not match guard');
 const optimization=profile.optimization?(profile.optimization.mode==='ngram-cache'?(profile.optimization.staticCachePath?'ngram-static':'ngram-dynamic'):null):'none';
 assert(optimization!==null,'Unsupported cache optimization');
 if(optimization!=='none')assert(guard.optimizationEvidence?.cleanup?.valid===true,'Optimization guard cleanup evidence missing');
 const version=normalizeRuntimeVersion(hardware.runtimes?.[kind]?.version);
 return {backend:kind,version,contextTokens:integer(c.contextTokens),cacheTypeK:c.cacheTypeK??null,cacheTypeV:c.cacheTypeV??null,
  flashAttention:flash(c.flashAttention),batchSize:integer(c.batchSize),microbatchSize:integer(c.microbatchSize),threads:integer(c.threads),optimization};
}
function guardedMemory(guard,runtime){
 const g=guard.memorySafety;
 assert(guard.completed===true&&!guard.failure&&g?.breach===null&&g.cleanup?.confirmed===true&&g.killRequested===false&&g.swapoutDelta===0,'Lifecycle is not a completed, cleaned, pressure-free memory-guarded run');
 assert(Number.isSafeInteger(g.processSamples)&&g.processSamples>=3,'Insufficient live process samples');
 if(runtime.backend==='llama.cpp-cuda'){
  assert(g.residency==='gpu-reported-full'&&g.strictCudaEvidence?.state==='verified','Strict full device residency not verified');
  assert(g.devicePeakBytes===g.peakGpuProcessBytes,'Inconsistent CUDA peak telemetry');
 }
 if(runtime.backend==='llama.cpp-metal')assert(g.devicePeakBytes===g.peakPhysicalFootprintBytes,'Inconsistent macOS physical-footprint ledger');
 if(runtime.backend==='llama.cpp-cpu')assert(g.devicePeakBytes===g.peakRssBytes,'Inconsistent Linux high-water ledger');
 return {scope:runtime.backend==='llama.cpp-cuda'?'cuda-process-vram':runtime.backend==='llama.cpp-metal'?'macos-process-physical-footprint':'linux-process-rss-high-water',
  peakBytes:g.devicePeakBytes,ceilingBytes:g.ceilingBytes,hostReserveBytes:g.hostReserveBytes,gpuReserveBytes:runtime.backend==='llama.cpp-cuda'?g.gpuReserveBytes:null,
  minHostAvailableBytes:g.minHostAvailableBytes,minGpuFreeBytes:runtime.backend==='llama.cpp-cuda'?g.minGpuFreeBytes:null,samples:g.processSamples,samplingIntervalMs:g.sampleIntervalMs};
}
function performanceResult(p,commit,runtime){
 const t=p.trials,s=p.summary,b=p.settings;
 assert(!p.loadFailure&&!p.cleanupFailure&&s?.infrastructureFailures===0&&Array.isArray(t)&&t.length>0&&t.length===s.trials&&b,'Incomplete performance archive');
 assert(t.every(x=>typeof x.caseId==='string'&&Number.isSafeInteger(x.repetition)&&Number.isSafeInteger(x.seed)),'Performance case identity unavailable');
 const exact=p.benchmarkVersion==='automation-inference-v1'&&p.comparable===true&&Number.isSafeInteger(p.matchedGenerationLength)&&p.matchedGenerationLength===b.maxTokens&&t.every(x=>x.status==='ok'&&x.usage?.outputTokens===b.maxTokens)&&s.completed===t.length;
 const kind='performance',protocol={version:exact?'automation-inference-v1':'runtime-smoke-v1',suite:exact?'inference-128':'runtime-smoke',
  caseSetSha256:stableHash(t.map(x=>[x.caseId,x.repetition,x.seed])),samples:t.length,seed:b.seed,contextTokens:runtime.contextTokens,maxTokens:b.maxTokens,
  timeoutMs:null,requestTimeoutMs:b.timeoutMs,repetitions:b.repetitions,warmups:b.warmups,framework:null,frameworkVersion:null,
  temperature:n(b.temperature),topP:n(b.top_p),topK:integer(b.top_k),thinking:typeof b.thinking==='boolean'?b.thinking:null};
 const metrics={completed:s.completed,generationTokensPerSecond:median(s.generationTokensPerSecond),promptTokensPerSecond:median(s.promptTokensPerSecond),
  ttftMs:median(s.ttftMs),endToEndOutputTokensPerSecond:median(s.endToEndOutputTokensPerSecond)};
 if(metrics.completed<1||metrics.generationTokensPerSecond===null&&metrics.endToEndOutputTokensPerSecond===null)return null;
 return {kind,protocol,protocolSha256:protocolDigest(protocol,commit),comparable:exact&&metrics.generationTokensPerSecond!==null,metrics};
}
const require=createRequire(import.meta.url);
function domainEvaluator(professional=false){
 try{return {domain:require(professional?'../packages/badgr-local/src/enhanced/professional-work.js':'../packages/badgr-local/src/enhanced/domain-scorecard.js'),fixtures:require('../packages/badgr-local/src/enhanced/fixtures/suites.js')};}
 catch{throw Error('Trusted domain evaluator source is unavailable; do not infer domain scores');}
}
function domainTrials(p,records,guard,{dedicated=false}={}){
 assert(typeof p.runId==='string'&&p.runId.length>0&&Array.isArray(p.caseIds)&&p.caseIds.every(x=>typeof x==='string')&&new Set(p.caseIds).size===p.caseIds.length,'Domain case IDs invalid');
 const linked=records.filter(r=>r.kind==='agent'&&r.payload?.kind==='trial'&&r.payload.runId===p.runId&&r.payload.scheduleRunId===guard.scheduleRunId&&r.payload.artifactId===p.artifactId&&r.payload.scheduled===true);
 const byCase=new Map(linked.map(r=>[r.payload.trial?.id,r.payload.trial]));
 const actualIds=dedicated?p.caseIds.slice(0,p.completedCases):p.caseIds;
 assert(linked.length===actualIds.length&&byCase.size===linked.length&&actualIds.every(id=>byCase.has(id)),'Domain trial archive missing or duplicated');
 return actualIds.map(id=>byCase.get(id));
}
function verifiedDomainScorecard(p,records,guard,{dedicated=false,professional=false}={}){
 const source=professional?p.professionalScorecard:p.domainScorecard,scope=dedicated?'dedicated':'legacy-partial',protocol=professional?'professional-work-v1':'domain-scorecard-v1';
 assert(source&&source.protocol===protocol&&source.scope===scope&&p.profileConfig?.budget&&p.profileConfig?.seed!==undefined,'Invalid domain study archive');
 const {domain,fixtures}=domainEvaluator(professional),trials=domainTrials(p,records,guard,{dedicated}),budget=p.profileConfig.budget;
 let cases;
 if(dedicated){
  assert((professional?[8,16,24]:[9,18,27]).includes(p.requestedCases)&&p.completedCases===trials.length&&p.completedCases<=p.requestedCases&&p.caseIds.length===p.requestedCases&&p.profileConfig.seed===(professional?domain.PROFESSIONAL_SEED:domain.DOMAIN_SEED),'Invalid dedicated study count or seed');
  cases=(professional?domain.selectProfessionalCases:domain.selectDomainCases)(p.requestedCases);
  assert(p.caseIds.every((id,i)=>id===cases[i]?.id),'Dedicated planned IDs are not the exact requested fixture roster');
  const promotion=(guard.reportIds??[]).map(id=>records.find(r=>r.id===id)).filter(r=>r?.kind==='plan'&&r.payload?.kind===(professional?'scheduled-professional-promotion':'scheduled-domain-promotion'));
  const expectedPromotion=source.complete?'completed':source.rows?.some(r=>r.measured>0)?'partial':'not-measured';
  assert(promotion.length===1&&promotion[0].payload.scheduleRunId===guard.scheduleRunId&&promotion[0].payload.artifactId===guard.artifactId&&promotion[0].payload.protocol===protocol&&promotion[0].payload.requestedCases===p.requestedCases&&promotion[0].payload.domainPromotion===expectedPromotion,'Dedicated promotion archive mismatch');
 }else{
  const reference=fixtures.buildCases('standard',p.profileConfig.seed),byId=new Map(reference.map(c=>[c.id,c]));
  assert(trials.length===p.requestedCases&&p.completedCases===trials.length&&p.caseIds.every(id=>byId.has(id)),'Legacy source fixture identity is unavailable');
  cases=p.caseIds.map(id=>byId.get(id));
 }
 const recomputed=professional?domain.summarizeProfessionalScorecard({results:trials,budget,cap:p.requestedCases}):domain.summarizeDomainScorecard({cases,results:trials,budget,scope,...(dedicated?{maxCases:p.requestedCases}:{})});
 assert(stableHash(recomputed)===stableHash(source),'Archived domain scorecard disagrees with independently reconstructed trusted fixtures/trials');
 // Explicit whitelist: limitations and arbitrary private fields never exported.
 const card={protocol:recomputed.protocol,scope:recomputed.scope,fingerprint:recomputed.fingerprint,seed:recomputed.seed,rows:recomputed.rows.map(r=>({domain:r.domain,status:r.status,expected:r.expected,requested:r.requested,measured:r.measured,strictSuccesses:r.strictSuccesses,elapsedSeconds:r.elapsedSeconds,strictSuccessRate:r.strictSuccessRate,correctTasksPerMinute:r.correctTasksPerMinute,fingerprint:r.fingerprint,plannedFingerprint:r.plannedFingerprint,observedFingerprint:r.observedFingerprint})),requested:recomputed.requested,expected:recomputed.expected,complete:recomputed.complete,...(professional?{capabilities:{multimodal:recomputed.capabilities.multimodal,native_xlsx:recomputed.capabilities.native_xlsx,long_term_memory:recomputed.capabilities.long_term_memory,live_web:recomputed.capabilities.live_web}}:{})};
 const totals=validateDomainScorecard(card,{dedicated,professional});return {card,totals,cases,trials};
}
function dedicatedDomainResult(p,records,guard,commit,runtime){
 const professional=p.level==='professional-work-v1';
 const {card,totals,cases,trials}=verifiedDomainScorecard(p,records,guard,{dedicated:true,professional}),b=p.profileConfig.budget,s=p.summary;
 assert(b.context===runtime.contextTokens,'Domain benchmark context differs from measured runtime');
 const observed=trials.filter(t=>!['infrastructure_failure','cancelled','disabled'].includes(t.status));
 assert(observed.length===totals.measured&&observed.every(t=>typeof t.strictSuccess==='boolean'&&typeof t.functionalSuccess==='boolean'&&Number.isFinite(t.elapsedSeconds)&&t.elapsedSeconds>0),'Dedicated measured trial mismatch');
 const functional=observed.filter(t=>t.functionalSuccess).length;
 assert(s&&s.attempted===trials.length&&s.measured===totals.measured&&s.strictSuccesses===totals.strict&&s.functionalSuccesses===functional&&Math.abs(s.elapsedSeconds-totals.elapsed)<1e-6&&observed.filter(t=>t.strictSuccess).length===totals.strict,'Dedicated summary disagrees with measured scorecard');
 const protocol={version:'badgr-agent-case-v1',suite:card.protocol,caseSetSha256:stableHash(cases.map(c=>[c.id,c.version,c.seed,stableHash(c.fixture??{})])),samples:card.requested,seed:card.seed,contextTokens:runtime.contextTokens,maxTokens:b.maxTokens,timeoutMs:b.timeoutMs,requestTimeoutMs:b.requestTimeoutMs,repetitions:1,warmups:0,framework:p.framework??'reference',frameworkVersion:p.frameworkVersion??null,temperature:null,topP:null,topK:null,thinking:null};
 return {kind:'agent',protocol,protocolSha256:protocolDigest(protocol,commit),comparable:false,metrics:{measured:totals.measured,strictSuccesses:totals.strict,functionalSuccesses:functional,elapsedSeconds:totals.elapsed},[professional?'professionalScorecard':'domainScorecard']:card};
}
function agentResult(p,records,guard,commit,runtime){
 if(['domain-scorecard-v1','professional-work-v1'].includes(p.level))return dedicatedDomainResult(p,records,guard,commit,runtime);
 assert(p.level!=='practical-heldout-v2'&&!Object.hasOwn(p,'practicalScorecard'),'Practical holdout v2 is private pending public-protocol review');
 const s=p.summary,b=p.profileConfig?.budget;
 assert(s&&s.measured===s.attempted&&s.measured===p.requestedCases&&s.measured===p.completedCases&&s.measured>0&&
  s.infrastructureFailures===0&&s.cancelled===0&&s.disabled===0&&Array.isArray(p.caseIds)&&p.caseIds.length===s.measured&&b,'Incomplete or unmatched agent archive');
 assert(Array.isArray(p.caseIds)&&p.caseIds.every(x=>typeof x==='string')&&new Set(p.caseIds).size===p.caseIds.length,'Agent case IDs invalid');
 const trialRows=records.filter(r=>r.kind==='agent'&&r.payload?.kind==='trial'&&r.payload.runId===p.runId&&r.payload.scheduleRunId===guard.scheduleRunId&&r.payload.artifactId===p.artifactId);
 const byCase=new Map(trialRows.map(r=>[r.payload.trial?.id,r.payload.trial]));
 assert(trialRows.length===p.caseIds.length&&byCase.size===p.caseIds.length&&p.caseIds.every(id=>byCase.has(id)),'All matched agent trial records must be present');
 const trials=p.caseIds.map(x=>byCase.get(x));
 assert(!trials.some(x=>x.version==='practical-heldout-v2'||x.id.startsWith('practical-heldout-v2/')),'Practical holdout trial cannot be relabeled as a v1 suite');
 assert(trials.every(x=>typeof x.strictSuccess==='boolean'&&typeof x.functionalSuccess==='boolean'&&typeof x.version==='string'&&Number.isSafeInteger(x.seed)&&n(x.elapsedSeconds)!==null&&!['infrastructure_failure','disabled','cancelled'].includes(x.status)),'Incomplete or invalid matched trial');
 const strict=trials.filter(x=>x.strictSuccess).length,functional=trials.filter(x=>x.functionalSuccess).length,elapsed=trials.reduce((sum,x)=>sum+x.elapsedSeconds,0);
 assert(strict===s.strictSuccesses&&functional===s.functionalSuccesses&&Math.abs(elapsed-s.elapsedSeconds)<1e-6&&elapsed>0,'Agent summary disagrees with matched trial outcomes');
 const kind='agent',protocol={version:'badgr-agent-case-v1',suite:p.level,caseSetSha256:stableHash(trials.map(t=>[t.id,t.version,t.seed,typeof t.fixtureHash==='string'?t.fixtureHash:null])),
  samples:trials.length,seed:p.profileConfig.seed,contextTokens:runtime.contextTokens,maxTokens:b.maxTokens,timeoutMs:b.timeoutMs,requestTimeoutMs:b.requestTimeoutMs,
  repetitions:1,warmups:0,framework:p.framework??'reference',frameworkVersion:p.frameworkVersion??null,temperature:null,topP:null,topK:null,thinking:null};
 const out={kind,protocol,protocolSha256:protocolDigest(protocol,commit),comparable:true,metrics:{measured:trials.length,strictSuccesses:strict,functionalSuccesses:functional,elapsedSeconds:elapsed}};
 if(Object.hasOwn(p,'domainScorecard'))out.domainScorecard=verifiedDomainScorecard(p,records,guard).card;return out;
}
/** Accepts a private enhanced export. Only allowlisted fields flow to output. */
export function summarizeGuardedArchive(records,{runId,modelRepo,revision,quantization,badgrCommit,mode='default'}){
 assert(['default','coverage-companion','agentic-rating'].includes(mode),'Unknown contribution export mode');
 assert(Array.isArray(records)&&records.length<=100000,'Invalid private archive records');
 const seen=new Set();
 for(const record of records){assert(record?.schema===1&&typeof record.id==='string'&&!seen.has(record.id),'Invalid or duplicate private record ID');seen.add(record.id);}
 const byId=new Map(records.map(r=>[r.id,r]));
 const guardRow=byId.get(runId),guard=guardRow?.payload;
 assert(guardRow?.kind==='plan'&&guard?.kind==='scheduled-result'&&guard.scheduled===true&&guard.completed===true&&Array.isArray(guard.reportIds)&&guard.reportIds.length>0&&guard.reportIds.length<=4096,'Select a completed guarded scheduled-result record');
 const coverageLinked=guard.reportIds.filter(id=>byId.get(id)?.payload?.kind==='coverage-batch');
 if(mode==='agentic-rating')return summarizeFinalizedAgentic(records,{runId,modelRepo,revision,quantization,badgrCommit});
 if(mode==='default'&&coverageLinked.length)return summarizeFinalizedCoverage(records,{runId,modelRepo,revision,quantization,badgrCommit});
 if(mode==='coverage-companion'){
  assert(coverageLinked.length===1,'Companion requires exactly one linked finalized coverage batch');
  // Prove the untouched source/lifecycle/cohort first. Never hide the batch
  // or edit archived reportIds to force the ordinary converter branch.
  summarizeFinalizedCoverage(records,{runId,modelRepo,revision,quantization,badgrCommit});
 }

 const artifactSha=HASH.exec(guard.artifactId??'')?.[1]?.toLowerCase();
 assert(artifactSha&&typeof guard.scheduleRunId==='string','Verified artifact identity missing');
 let rows=guard.reportIds.map(id=>byId.get(id)).filter(r=>['performance','agent'].includes(r?.kind)&&r.payload?.kind==='run');
 if(mode==='coverage-companion')rows=verifiedCompanionRows(records,byId,guard,byId.get(coverageLinked[0]).payload.manifest,rows);
 assert(rows.length>0,'Linked benchmark summaries missing');
 assert(!rows.some(r=>r.payload.level==='practical-heldout-v2'||Object.hasOwn(r.payload,'practicalScorecard')),'Practical holdout v2 lifecycle is private pending public-protocol review');
 assert(rows.every(r=>r.payload.scheduled===true&&r.payload.scheduleRunId===guard.scheduleRunId&&r.payload.artifactId===guard.artifactId&&r.payload.profileConfig),'Linked benchmark identity mismatch');
 assert(rows.filter(r=>['domain-scorecard-v1','professional-work-v1'].includes(r.payload.level)).length<=1,'Multiple dedicated capability studies in one lifecycle are unsupported');
 const baseline=rows.find(r=>!['domain-scorecard-v1','professional-work-v1'].includes(r.payload.level));assert(baseline,'Domain study requires linked baseline lifecycle');const profile=baseline.payload.profileConfig,h=guard.hardware??baseline.payload.hardware,runtime=normalizeRuntime(guard,profile,h);
 const physical=p=>{const {budget,seed,...remaining}=p;return remaining};
 assert(rows.every(r=>(['domain-scorecard-v1','professional-work-v1'].includes(r.payload.level)?stableHash(physical(r.payload.profileConfig))===stableHash(physical(profile))&&stableHash(r.payload.profileConfig.budget)===stableHash({...profile.budget,maxTokens:Math.max(profile.budget.maxTokens,768)}):stableHash(r.payload.profileConfig)===stableHash(profile))&&stableHash(matchedHardware(r.payload.hardware,runtime.backend))===stableHash(matchedHardware(h,runtime.backend))),'Mixed hardware or launch profiles in lifecycle');
 const hardware=matchedHardware(h,runtime.backend),memory=guardedMemory(guard,runtime);
 const results=rows.map(r=>r.kind==='performance'?performanceResult(r.payload,badgrCommit,runtime):agentResult(r.payload,records,guard,badgrCommit,runtime)).filter(Boolean);
 if(mode==='coverage-companion')assert(results.length===2&&results.some(r=>r.kind==='performance')&&results.some(r=>r.kind==='agent'&&r.protocol.suite==='quick'),'Companion requires both observed runtime and Quick metrics');
 const contribution={schemaVersion:SCHEMA_VERSION,contributionId:null,provenance:{badgrCommit,evidence:'completed-guarded-lifecycle',artifactCheck:'sha256-verified-by-workflow',modelMetadata:'operator-declared-public-revision'},
  hardware,model:{repository:modelRepo,revision:revision.toLowerCase(),quantization:quantization.toUpperCase(),artifactSha256:artifactSha},runtime,memory,results};
 contribution.contributionId=contributionDigest(contribution);return validateContribution(contribution);
}
function verifiedCompanionRows(records,byId,guard,manifest,rows){
 assert(new Set(guard.reportIds).size===guard.reportIds.length&&guard.reportIds.every(id=>byId.has(id)),'Companion lifecycle has missing or duplicate report links');
 assert(typeof guard.automationIdentity==='string'&&guard.automationIdentity.length>0&&typeof guard.scheduleRunId==='string'&&guard.scheduleRunId.length>0,'Companion lifecycle identity unavailable');
 const perf=rows.filter(r=>r.kind==='performance'),quick=rows.filter(r=>r.kind==='agent'&&r.payload.level==='quick');
 assert(perf.length===1&&quick.length===1,'Companion requires one exact linked performance run and Quick run');
 const selected=rows.filter(r=>r.id===perf[0].id||r.id===quick[0].id);
 const {hardwareProfile}=require('../packages/badgr-local/src/enhanced/coverage-resume.js');
 const {summarizeTrials}=require('../packages/badgr-local/src/enhanced/tune.js');
 const sameLink=p=>p.scheduled===true&&p.scheduleRunId===guard.scheduleRunId&&p.automationIdentity===guard.automationIdentity&&p.artifactId===guard.artifactId;
 const sameHardware=p=>stableHash(hardwareProfile(p.hardware,manifest.adapter.kind))===stableHash(manifest.hardware);
 assert(selected.every(r=>sameLink(r.payload)&&sameHardware(r.payload)&&r.payload.profileConfig?.runtimeKind===manifest.adapter.kind&&stableHash(r.payload.profileConfig.launchConfig)===stableHash(manifest.launchConfig)),'Companion runtime/Quick identity differs from finalized coverage manifest');
 const p=perf[0].payload,q=quick[0].payload;
 assert(typeof p.runId==='string'&&p.runId.length>0&&typeof q.runId==='string'&&q.runId.length>0&&p.runId!==q.runId,'Companion run identity unavailable');
 assert(Array.isArray(p.trials)&&Array.isArray(p.warmupResults)&&p.trials.length>0&&p.trials.length+p.warmupResults.length<=31000,'Companion performance trials missing or excessive');
 const native=[...p.trials,...p.warmupResults],linked=records.filter(r=>r.kind==='performance'&&r.payload?.kind==='trial'&&r.payload.runId===p.runId);
 assert(linked.length===native.length&&linked.every(r=>sameLink(r.payload)&&sameHardware(r.payload)),'Companion performance trial archive has missing/mismatched links');
 const identity=t=>stableHash([t.caseId,t.repetition,t.seed,t.warmup]);
 const hashes=new Map(linked.map(r=>[identity(r.payload.trial??{}),stableHash(r.payload.trial??{})]));
 assert(hashes.size===native.length&&new Set(native.map(identity)).size===native.length&&native.every(t=>hashes.get(identity(t))===stableHash(t)),'Companion performance trial archive differs from embedded observations');
 // Recompute only trusted published numeric fields and counters. Never infer
 // generation timing from total wall time or turn a smoke run into full inference.
 const observed=summarizeTrials(p.trials),summary=p.summary;
 for(const k of ['trials','completed','infrastructureFailures'])assert(observed[k]===summary?.[k],'Companion performance counts differ from linked trials');
 for(const k of ['generationTokensPerSecond','promptTokensPerSecond','ttftMs','endToEndOutputTokensPerSecond'])assert(observed[k]?.median===summary?.[k]?.median,'Companion performance metrics differ from linked trials');
 const qTrials=records.filter(r=>r.kind==='agent'&&r.payload?.kind==='trial'&&r.payload.runId===q.runId);
 assert(qTrials.length===q.requestedCases&&qTrials.every(r=>sameLink(r.payload)&&sameHardware(r.payload)),'Companion Quick trial archive has missing/mismatched links');
 const {buildCases}=require('../packages/badgr-local/src/enhanced/fixtures/suites.js');
 const expected=buildCases('quick',q.profileConfig.seed),byCase=new Map(qTrials.map(r=>[r.payload.trial?.id,r.payload.trial])),rawHash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert(q.requestedCases===expected.length&&q.caseIds?.length===expected.length&&byCase.size===expected.length&&expected.every((c,i)=>{
  const t=byCase.get(c.id);
  return q.caseIds[i]===c.id&&t?.version===c.version&&t.seed===c.seed&&t.caseHash===rawHash(c)&&t.fixtureHash===rawHash(c.fixture??{});
 }),'Companion Quick cases differ from trusted exact fixtures');
 return selected;
}
function summarizeFinalizedCoverage(records,{runId,modelRepo,revision,quantization,badgrCommit}){
 const guard=records.find(r=>r.id===runId)?.payload,batch=records.find(r=>guard.reportIds.includes(r.id)&&r.payload?.kind==='coverage-batch')?.payload,m=batch?.manifest;
 const artifactSha=HASH.exec(guard.artifactId??'')?.[1]?.toLowerCase();assert(artifactSha,'Coverage artifact missing');
 const audit=verifyPrivateCoverageArchive(records,{runId,revision:revision.toLowerCase(),artifactSha256:artifactSha,requireFinalized:true,badgrCommit});assert(audit.publishable,'Finalized coverage not verified');
 const {limitations,...scorecard}=audit.scorecard,totals=validateDomainScorecard(scorecard,{dedicated:true,professional:audit.fixtureProtocol==='professional-work-v1'});
 const kind=guard.memorySafety.kind,runtime=normalizeRuntime(guard,{runtimeKind:kind,launchConfig:m.actualConfig},guard.hardware),hardware=matchedHardware(guard.hardware,kind),a=audit.memory;
 const memory={scope:kind==='llama.cpp-cuda'?'cuda-process-vram':kind==='llama.cpp-metal'?'macos-process-physical-footprint':'linux-process-rss-high-water',peakBytes:a.peakBytes,ceilingBytes:a.ceilingBytes,hostReserveBytes:a.hostReserveBytes,gpuReserveBytes:kind==='llama.cpp-cuda'?a.gpuReserveBytes:null,minHostAvailableBytes:a.minHostAvailableBytes,minGpuFreeBytes:kind==='llama.cpp-cuda'?a.minGpuFreeBytes:null,samples:a.samples,samplingIntervalMs:a.sampleIntervalMs};
 const protocol={version:'badgr-agent-case-v1',suite:'coverage-resume-v1',caseSetSha256:stableHash({fixture:audit.fixtureProtocol,planned:scorecard.rows.map(r=>r.plannedFingerprint)}),samples:audit.expected,seed:scorecard.seed,contextTokens:runtime.contextTokens,maxTokens:m.budget.maxTokens,timeoutMs:m.budget.timeoutMs,requestTimeoutMs:m.budget.requestTimeoutMs,repetitions:1,warmups:0,framework:'reference',frameworkVersion:null,temperature:null,topP:null,topK:null,thinking:null};
 const result={kind:'agent',protocol,protocolSha256:protocolDigest(protocol,badgrCommit),comparable:false,metrics:{measured:totals.measured,strictSuccesses:totals.strict,functionalSuccesses:null,elapsedSeconds:totals.elapsed},coverageScorecard:{protocol:'coverage-resume-v1',fixtureProtocol:audit.fixtureProtocol,batches:audit.batches,expected:audit.expected,measured:audit.measured,complete:audit.complete,scorecard}};
 const out={schemaVersion:SCHEMA_VERSION,contributionId:null,provenance:{badgrCommit,evidence:'completed-guarded-coverage-cohort',artifactCheck:'sha256-verified-by-workflow',modelMetadata:'operator-declared-public-revision'},hardware,model:{repository:modelRepo,revision:revision.toLowerCase(),quantization:quantization.toUpperCase(),artifactSha256:artifactSha},runtime,memory,results:[result]};out.contributionId=contributionDigest(out);return validateContribution(out);
}
/** Deterministic, optional date-only projection from the exact same validated archive.
 * Never substitutes acquisition, Git, model-card revision or publication timestamps. */
export function summarizeGuardedDateMetadata(records,args){
 const contribution=summarizeGuardedArchive(records,args),byId=new Map(records.map(r=>[r.id,r])),guardRow=byId.get(args.runId),guard=guardRow.payload,tests=[],guardAt=canonicalRecordedAt(guardRow.at);
 const add=(result,row,evidence)=>{
  const at=canonicalRecordedAt(row?.at);
  if(!result||!at||!guardAt||at>guardAt)return;
  tests.push({contributionId:contribution.contributionId,protocolSha256:result.protocolSha256,recordedAt:at,evidence});
 };
 const linked=guard.reportIds.map(id=>byId.get(id));
 if(contribution.provenance.evidence==='completed-guarded-coverage-cohort'){
  // The successful converter has already checked the finalized chronological prefix
  // and every reused guarded batch. Never use a future batch or finalization timestamp.
  const target=linked.find(r=>r?.kind==='plan'&&r.payload?.kind==='coverage-batch');
  const cohort=records.filter(r=>r.kind==='plan'&&r.payload?.kind==='coverage-batch'&&r.payload.cohortId===target.payload.cohortId).sort((a,b)=>a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
  const prefix=cohort.slice(0,cohort.findIndex(r=>r.id===target.id)+1);
  const measured=prefix.filter(r=>Number.isSafeInteger(r.payload.newMeasured)&&r.payload.newMeasured>0);
  if(measured.length)add(contribution.results[0],measured.at(-1),'guarded-coverage-batch-record-at');
 }else{
  for(const row of linked.filter(r=>['performance','agent'].includes(r?.kind)&&r.payload?.kind==='run')){
   const result=row.kind==='performance'?performanceResult(row.payload,args.badgrCommit,contribution.runtime):agentResult(row.payload,records,guard,args.badgrCommit,contribution.runtime);
   if(result&&contribution.results.some(r=>r.protocolSha256===result.protocolSha256))add(result,row,'guarded-run-record-at');
  }
 }
 const out={schemaVersion:1,releases:[],tests:tests.sort((a,b)=>a.protocolSha256.localeCompare(b.protocolSha256))};
 return validateDateMetadata(out,[contribution]);
}
function auditedAgentic(records,{runId,revision,badgrCommit}){
 const guard=records.find(r=>r.id===runId)?.payload,artifactSha=HASH.exec(guard?.artifactId??'')?.[1]?.toLowerCase();
 assert(artifactSha&&Array.isArray(guard.reportIds),'Agentic lifecycle artifact missing');
 const batch=records.find(r=>guard.reportIds.includes(r.id)&&r.payload?.kind==='coverage-batch')?.payload,m=batch?.manifest;
 assert(m?.fixtureProtocol==='agentic-rating-v1'&&m.adapter?.framework==='reference'&&m.adapter?.frameworkVersion===null,'Exact reference Agentic cohort required');
 const audit=verifyPrivateCoverageArchive(records,{runId,revision:revision.toLowerCase(),artifactSha256:artifactSha,requireFinalized:true,badgrCommit,allowAgentic:true});
 assert(audit.publishable&&audit.fixtureProtocol==='agentic-rating-v1'&&audit.expected===54&&audit.scorecard.protocol==='agentic-rating-v1','Independent Agentic finalization proof unavailable');
 return {guard,artifactSha,m,audit};
}
/** Status-only private-to-public reduction. Not a contribution or rank. */
export function summarizeAgenticProgress(records,options){
 const {audit}=auditedAgentic(records,options);
 return {protocol:'agentic-rating-v1',batches:audit.batches,measured:audit.measured,expected:54,complete:audit.complete,rankable:false,rating:null,status:audit.complete?'complete-awaiting-rating-export':'partial-unranked'};
}
function summarizeFinalizedAgentic(records,{runId,modelRepo,revision,quantization,badgrCommit}){
 const {guard,artifactSha,m,audit}=auditedAgentic(records,{runId,revision,badgrCommit});
 const s=audit.scorecard;
 assert(audit.complete&&audit.measured===54&&s.complete&&s.rankable&&s.criteria.possible===216&&s.criteria.observedPossible===216&&Number.isFinite(s.rating)&&s.strict.correct===audit.strictSuccesses&&s.provenance?.framework==='reference'&&s.provenance.frameworkVersion===null,'Incomplete Agentic cohort: export progress status only, no rating');
 const kind=guard.memorySafety.kind,runtime=normalizeRuntime(guard,{runtimeKind:kind,launchConfig:m.actualConfig},guard.hardware),hardware=matchedHardware(guard.hardware,kind),a=audit.memory;
 const memory={scope:kind==='llama.cpp-cuda'?'cuda-process-vram':kind==='llama.cpp-metal'?'macos-process-physical-footprint':'linux-process-rss-high-water',peakBytes:a.peakBytes,ceilingBytes:a.ceilingBytes,hostReserveBytes:a.hostReserveBytes,gpuReserveBytes:kind==='llama.cpp-cuda'?a.gpuReserveBytes:null,minHostAvailableBytes:a.minHostAvailableBytes,minGpuFreeBytes:kind==='llama.cpp-cuda'?a.minGpuFreeBytes:null,samples:a.samples,samplingIntervalMs:a.sampleIntervalMs};
 const fixtureSha256=s.provenance.fixtureSha256,comparisonFingerprint=s.comparisonFingerprint;
 const protocol={version:'badgr-agent-case-v1',suite:'agentic-rating-v1',caseSetSha256:stableHash({fixtureSha256,comparisonFingerprint}),samples:54,seed:61429,contextTokens:runtime.contextTokens,maxTokens:m.budget.maxTokens,timeoutMs:m.budget.timeoutMs,requestTimeoutMs:m.budget.requestTimeoutMs,repetitions:1,warmups:0,framework:'reference',frameworkVersion:null,temperature:m.budget.temperature,topP:m.budget.topP,topK:m.budget.topK,thinking:m.budget.thinking};
 const group=(x,key)=>({[key]:x[key],measured:x.coverage.measured,criteriaEarned:x.criteria.earned,criteriaPossible:x.criteria.possible,strictSuccesses:x.strict.correct});
 const agenticScorecard={protocol:'agentic-rating-v1',batches:audit.batches,expected:54,measured:54,complete:true,criteriaEarned:s.criteria.earned,criteriaPossible:216,strictSuccesses:s.strict.correct,rating:s.rating,fixtureSha256,comparisonFingerprint,domains:s.domains.map(x=>group(x,'domain')),difficulty:s.difficulty.map(x=>group(x,'difficulty')),diagnostics:{measured:s.diagnostics.measured,nativeToolUsed:s.diagnostics.nativeToolUsed,requiredToolsCompleted:s.diagnostics.requiredToolsCompleted,formatCompliant:s.diagnostics.formatCompliant,workspaceSafe:s.diagnostics.workspaceSafe}};
 const result={kind:'agent',protocol,protocolSha256:protocolDigest(protocol,badgrCommit),comparable:true,metrics:{measured:54,strictSuccesses:s.strict.correct,functionalSuccesses:null,elapsedSeconds:s.elapsedSeconds},agenticScorecard};
 const out={schemaVersion:SCHEMA_VERSION,contributionId:null,provenance:{badgrCommit,evidence:'completed-guarded-coverage-cohort',artifactCheck:'sha256-verified-by-workflow',modelMetadata:'operator-declared-public-revision'},hardware,model:{repository:modelRepo,revision:revision.toLowerCase(),quantization:quantization.toUpperCase(),artifactSha256:artifactSha},runtime,memory,results:[result]};out.contributionId=contributionDigest(out);return validateContribution(out);
}
function readPrivate(file){
 const st=fs.lstatSync(file);assert(st.isFile()&&!st.isSymbolicLink()&&st.size<=512*1024*1024,'Private export must be regular JSON within size limit');
 let parsed;try{parsed=JSON.parse(fs.readFileSync(file,'utf8'))}catch{throw Error('Malformed private JSON export');}
 assert(parsed?.schema===1&&Array.isArray(parsed.records),'Unsupported enhanced JSON export');
 return parsed.records;
}
export function main(args=process.argv.slice(2)){
 const {values}=parseArgs({args,options:Object.fromEntries(['input','run-id','model-repo','revision','quantization','badgr-commit','output','mode','dates-output'].map(key=>[key,{type:'string'}])),strict:true});
 for(const key of ['input','run-id','model-repo','revision','quantization','badgr-commit','output'])assert(values[key],'Missing required option --'+key);
 const records=readPrivate(values.input),conversion={runId:values['run-id'],modelRepo:values['model-repo'],revision:values.revision,quantization:values.quantization,badgrCommit:values['badgr-commit'],mode:values.mode??'default'};
 const row=summarizeGuardedArchive(records,conversion);
 fs.mkdirSync(values.output,{recursive:true,mode:0o700});
 const root=fs.realpathSync(values.output),target=path.join(root,row.contributionId+'.json');
 const architecture=architectureMetadataFromArchive(records,row);
 let dateTarget=null,metadata=null;
 if(values['dates-output']){
  fs.mkdirSync(values['dates-output'],{recursive:true,mode:0o700});
  const dateRoot=fs.realpathSync(values['dates-output']);assert(dateRoot!==root,'Date metadata output must be separate from contribution output');
  metadata=summarizeGuardedDateMetadata(records,conversion);
  dateTarget=path.join(dateRoot,row.contributionId+'.dates.json');assert(!fs.existsSync(dateTarget),'Date metadata review output already exists');
 }
 // Exclusive writes make duplicate contributions reviewable, not overwrite existing work.
 fs.writeFileSync(target,JSON.stringify(row,null,2)+'\n',{flag:'wx',mode:0o600});
 if(dateTarget)fs.writeFileSync(dateTarget,JSON.stringify(metadata,null,2)+'\n',{flag:'wx',mode:0o600});
 if(architecture)try{const architectureRoot=path.join(root,'.architecture');fs.mkdirSync(architectureRoot,{recursive:true,mode:0o700});const st=fs.lstatSync(architectureRoot);assert(st.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync(architectureRoot)===architectureRoot,'Architecture review output must be a canonical subdirectory');const architectureTarget=path.join(architectureRoot,row.contributionId+'.architecture.json');fs.writeFileSync(architectureTarget,JSON.stringify(architecture,null,2)+'\n',{flag:'wx',mode:0o600});}catch{console.error('Optional architecture metadata sidecar not written; existing contribution preserved.');}
 console.log('Review generated contribution '+row.contributionId+'.json before copying to contributions/. Nothing published.');
 return target;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){try{main();}catch(e){console.error('Conversion rejected: '+(e instanceof Error?e.message:'Invalid input'));process.exitCode=1;}}
