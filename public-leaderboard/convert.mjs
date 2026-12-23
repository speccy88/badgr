// Explicit private-to-public reduction. Never uploads, publishes, or modifies the source archive.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {SCHEMA_VERSION,stableHash,contributionDigest,protocolDigest,normalizeDevice,normalizeRuntimeVersion,validateContribution} from './schema.mjs';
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
function agentResult(p,records,guard,commit,runtime){
 const s=p.summary,b=p.profileConfig?.budget;
 assert(s&&s.measured===s.attempted&&s.measured===p.requestedCases&&s.measured===p.completedCases&&s.measured>0&&
  s.infrastructureFailures===0&&s.cancelled===0&&s.disabled===0&&Array.isArray(p.caseIds)&&p.caseIds.length===s.measured&&b,'Incomplete or unmatched agent archive');
 assert(Array.isArray(p.caseIds)&&p.caseIds.every(x=>typeof x==='string')&&new Set(p.caseIds).size===p.caseIds.length,'Agent case IDs invalid');
 const trialRows=records.filter(r=>r.kind==='agent'&&r.payload?.kind==='trial'&&r.payload.runId===p.runId&&r.payload.scheduleRunId===guard.scheduleRunId&&r.payload.artifactId===p.artifactId);
 const byCase=new Map(trialRows.map(r=>[r.payload.trial?.id,r.payload.trial]));
 assert(trialRows.length===p.caseIds.length&&byCase.size===p.caseIds.length&&p.caseIds.every(id=>byCase.has(id)),'All matched agent trial records must be present');
 const trials=p.caseIds.map(x=>byCase.get(x));
 assert(trials.every(x=>typeof x.strictSuccess==='boolean'&&typeof x.functionalSuccess==='boolean'&&typeof x.version==='string'&&Number.isSafeInteger(x.seed)&&n(x.elapsedSeconds)!==null&&!['infrastructure_failure','disabled','cancelled'].includes(x.status)),'Incomplete or invalid matched trial');
 const strict=trials.filter(x=>x.strictSuccess).length,functional=trials.filter(x=>x.functionalSuccess).length,elapsed=trials.reduce((sum,x)=>sum+x.elapsedSeconds,0);
 assert(strict===s.strictSuccesses&&functional===s.functionalSuccesses&&Math.abs(elapsed-s.elapsedSeconds)<1e-6&&elapsed>0,'Agent summary disagrees with matched trial outcomes');
 const kind='agent',protocol={version:'badgr-agent-case-v1',suite:p.level,caseSetSha256:stableHash(trials.map(t=>[t.id,t.version,t.seed,typeof t.fixtureHash==='string'?t.fixtureHash:null])),
  samples:trials.length,seed:p.profileConfig.seed,contextTokens:runtime.contextTokens,maxTokens:b.maxTokens,timeoutMs:b.timeoutMs,requestTimeoutMs:b.requestTimeoutMs,
  repetitions:1,warmups:0,framework:p.framework??'reference',frameworkVersion:p.frameworkVersion??null,temperature:null,topP:null,topK:null,thinking:null};
 return {kind,protocol,protocolSha256:protocolDigest(protocol,commit),comparable:true,metrics:{measured:trials.length,strictSuccesses:strict,functionalSuccesses:functional,elapsedSeconds:elapsed}};
}
/** Accepts a private enhanced export. Only allowlisted fields flow to output. */
export function summarizeGuardedArchive(records,{runId,modelRepo,revision,quantization,badgrCommit}){
 assert(Array.isArray(records)&&records.length<=100000,'Invalid private archive records');
 const seen=new Set();
 for(const record of records){assert(record?.schema===1&&typeof record.id==='string'&&!seen.has(record.id),'Invalid or duplicate private record ID');seen.add(record.id);}
 const byId=new Map(records.map(r=>[r.id,r]));
 const guardRow=byId.get(runId),guard=guardRow?.payload;
 assert(guardRow?.kind==='plan'&&guard?.kind==='scheduled-result'&&guard.scheduled===true&&guard.completed===true&&Array.isArray(guard.reportIds)&&guard.reportIds.length>0,'Select a completed guarded scheduled-result record');
 const artifactSha=HASH.exec(guard.artifactId??'')?.[1]?.toLowerCase();
 assert(artifactSha&&typeof guard.scheduleRunId==='string','Verified artifact identity missing');
 const rows=guard.reportIds.map(id=>byId.get(id)).filter(r=>['performance','agent'].includes(r?.kind)&&r.payload?.kind==='run');
 assert(rows.length>0,'Linked benchmark summaries missing');
 assert(rows.every(r=>r.payload.scheduled===true&&r.payload.scheduleRunId===guard.scheduleRunId&&r.payload.artifactId===guard.artifactId&&r.payload.profileConfig),'Linked benchmark identity mismatch');
 const profile=rows[0].payload.profileConfig,h=guard.hardware??rows[0].payload.hardware,runtime=normalizeRuntime(guard,profile,h);
 assert(rows.every(r=>stableHash(r.payload.profileConfig)===stableHash(profile)&&stableHash(matchedHardware(r.payload.hardware,runtime.backend))===stableHash(matchedHardware(h,runtime.backend))),'Mixed hardware or launch profiles in lifecycle');
 const hardware=matchedHardware(h,runtime.backend),memory=guardedMemory(guard,runtime);
 const results=rows.map(r=>r.kind==='performance'?performanceResult(r.payload,badgrCommit,runtime):agentResult(r.payload,records,guard,badgrCommit,runtime)).filter(Boolean);
 const contribution={schemaVersion:SCHEMA_VERSION,contributionId:null,provenance:{badgrCommit,evidence:'completed-guarded-lifecycle',artifactCheck:'sha256-verified-by-workflow',modelMetadata:'operator-declared-public-revision'},
  hardware,model:{repository:modelRepo,revision:revision.toLowerCase(),quantization:quantization.toUpperCase(),artifactSha256:artifactSha},runtime,memory,results};
 contribution.contributionId=contributionDigest(contribution);return validateContribution(contribution);
}
function readPrivate(file){
 const st=fs.lstatSync(file);assert(st.isFile()&&!st.isSymbolicLink()&&st.size<=512*1024*1024,'Private export must be regular JSON within size limit');
 let parsed;try{parsed=JSON.parse(fs.readFileSync(file,'utf8'))}catch{throw Error('Malformed private JSON export');}
 assert(parsed?.schema===1&&Array.isArray(parsed.records),'Unsupported enhanced JSON export');
 return parsed.records;
}
export function main(args=process.argv.slice(2)){
 const {values}=parseArgs({args,options:Object.fromEntries(['input','run-id','model-repo','revision','quantization','badgr-commit','output'].map(key=>[key,{type:'string'}])),strict:true});
 for(const key of ['input','run-id','model-repo','revision','quantization','badgr-commit','output'])assert(values[key],'Missing required option --'+key);
 const row=summarizeGuardedArchive(readPrivate(values.input),{runId:values['run-id'],modelRepo:values['model-repo'],revision:values.revision,quantization:values.quantization,badgrCommit:values['badgr-commit']});
 fs.mkdirSync(values.output,{recursive:true,mode:0o700});
 const root=fs.realpathSync(values.output),target=path.join(root,row.contributionId+'.json');
 // Exclusive writes make duplicate contributions reviewable, not overwrite existing work.
 fs.writeFileSync(target,JSON.stringify(row,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Review generated contribution '+row.contributionId+'.json before copying to contributions/. Nothing published.');
 return target;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){try{main();}catch(e){console.error('Conversion rejected: '+(e instanceof Error?e.message:'Invalid input'));process.exitCode=1;}}
