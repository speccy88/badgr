// SPDX-License-Identifier: Apache-2.0
// Additive versioned records inside the existing SQLite envelope v1. No DDL,
// no store or scheduler changes, no retroactive legacy-result promotion.
import {envelope,stableHash} from './store.js';
import {validSourceProof} from './coverage-finalization.js';
import {validQuickGuard} from './quick-baseline-proof.js';
import {revalidateGeneralModelEvidence} from './general-model-identity.js';
import {validateEngineIdentity,validateEngineArtifact,validateEngineHardware,validateEngineWorkload,validateEngineConfiguration,completeEngineObservation,validateEngineObservation,ENGINE_METRICS,engineUnavailableMetric} from './engine-observation-contract.js';
const req=(v,m)=>{if(!v)throw Error(m)},same=(a,b)=>stableHash(a)===stableHash(b),HEX=/^[a-f0-9]{64}$/;
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k.split(',').sort().join(',');
const hex=v=>typeof v==='string'&&HEX.test(v),safeId=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(v);
function ref(store,r,kind,scope){const o=store.get(r?.id);req(keys(r,'id,digest')&&hex(r.digest)&&o?.schema===1&&o.kind==='plan'&&o.payload?.kind===kind&&stableHash(o)===r.digest,'Exact engine observation evidence reference missing');if(scope)req(o.payload.scheduled===true&&o.payload.scheduleRunId===scope.scheduleRunId&&o.payload.automationIdentity===scope.automationIdentity&&o.payload.artifactId===scope.artifactId,'Engine observation evidence scope mismatch');return o;}
const REQUIRED_SOURCE_PATHS=['engine-observation-archive.js','engine-observation-contract.js','engine-platform.js','scheduled-workflow.js','coverage-finalization.js','coverage-resume.js','quick-baseline-proof.js','store.js'].map(name=>'packages/badgr-local/src/enhanced/'+name);
function positiveSourceProof(p){return validSourceProof(p)&&REQUIRED_SOURCE_PATHS.every(path=>p.files.some(f=>f.path===path&&hex(f.sha256)&&f.sha256!=='0'.repeat(64)));}
const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;};
const measure=(value,method,samples=1)=>({state:'measured',value,method,samples,denominator:null,numerator:null,reason:null});
const absent=()=>Object.fromEntries(ENGINE_METRICS.map(k=>[k,engineUnavailableMetric('not-reported')]));
function hardwareFromLifecycle(h){
 req(h?.source==='detected'&&Array.isArray(h.gpus)&&h.cpu&&h.memory,'Detected hardware required');
 const sanitize=s=>String(s??'').replace(/\(R\)|\(TM\)|®|™/gi,'').replace(/\s+CPU\s*@\s*.*$/i,'').replace(/\s+CPU$/i,'').replace(/\s+/g,' ').trim();
 const bounded=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:null,version=(v,rx)=>typeof v==='string'&&rx.test(v)&&!/(?:localhost|\.local|sk-|ghp_|eyJ)/i.test(v)?v:null;
 const safeName=v=>{const s=sanitize(v);return /^(?:NVIDIA|AMD|Intel|Apple M[0-9]|ARM Cortex|Qualcomm Snapdragon|Google TPU|Hailo|Synaptics|Other verified)[A-Za-z0-9 ._()+-]{0,95}$/.test(s)&&!/(?:localhost|\.local|sk-|ghp_|eyJ|(?:\d{1,3}\.){3}\d{1,3})/i.test(s)?s:null;};
 const cpuName=safeName(h.cpu.model),cpuVendor=/^Apple M/i.test(cpuName??'')?'apple':/^Intel/i.test(cpuName??'')?'intel':/^AMD/i.test(cpuName??'')?'amd':/^ARM/i.test(cpuName??'')?'arm':/^Qualcomm/i.test(cpuName??'')?'qualcomm':'other';
 const isa=Array.isArray(h.cpu.instructionSets)&&h.cpu.instructionSets.length>0&&h.cpu.instructionSets.length<=128&&h.cpu.instructionSets.every(v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(v))?[...new Set(h.cpu.instructionSets)].sort():null;
 const cpu={model:cpuName,logicalCores:bounded(h.cpu.logicalCores,1,4096),physicalCores:bounded(h.cpu.physicalCores,1,4096),instructionSets:isa};
 const devices=[{kind:'cpu',vendor:cpuVendor,name:cpuName,memoryBytes:h.memory.totalBytes??null,driverVersion:null,pcieState:'not-applicable',pcieGeneration:null,pcieWidth:null,cores:cpu.physicalCores,unified:h.memory.unified??null},...h.gpus.map(g=>({kind:'gpu',vendor:g.vendor,name:safeName(g.name),memoryBytes:g.totalBytes??null,driverVersion:version(g.driverVersion,/^\d[0-9A-Za-z.+_-]{0,63}$/),pcieState:g.vendor==='apple'&&g.unified===true?'not-applicable':bounded(g.pcieGeneration,1,16)!==null&&bounded(g.pcieWidth,1,128)!==null?'verified':'unknown',pcieGeneration:g.vendor==='apple'&&g.unified===true?null:bounded(g.pcieGeneration,1,16),pcieWidth:g.vendor==='apple'&&g.unified===true?null:bounded(g.pcieWidth,1,128),cores:bounded(g.cores,1,1e8),unified:typeof g.unified==='boolean'?g.unified:null}))];
 const p={platform:h.platform,architecture:h.architecture,osRelease:version(h.release,/^\d{1,4}(?:\.\d{1,9}){1,4}(?:[-_.](?:\d{1,9}|generic|lowlatency|amd64|arm64|x86_64|aarch64|aws|azure|gcp|arch\d*|lts|rt\d*|microsoft|WSL\d*|ubuntu|debian)){0,10}$/i),cpu,devices,systemMemoryBytes:h.memory.totalBytes??null,unifiedMemory:h.memory.unified??null};return validateEngineHardware({...p,identityDigest:stableHash(p)});
}
export {hardwareFromLifecycle as engineHardwareFromDetected};
function artifactProof(store,a,proof){
 // First verified positive lane is a single immutable public GGUF. Other
 // formats need their own actual multi-file and runtime proof adapter; no
 // inference from file extension, repository labels or borrowed server.
 req(a.format==='gguf'&&proof?.model&&revalidateGeneralModelEvidence({store,model:proof.model,evidence:proof.evidence})&&a.repository===proof.model.repository&&a.revision===proof.model.revision&&a.artifactSha256===proof.model.artifactSha256&&a.artifactBytes===proof.model.sizeBytes&&a.quantization===proof.model.quantization&&proof.tokenizerDigest===a.tokenizerDigest,'Exact supported immutable artifact/publisher evidence unavailable');return stableHash(proof);
}
function nativeGuard({engine,life,run}){
 const l=life.payload,g=l.memorySafety,p=run.payload;
 req(engine.engineId==='llama.cpp'&&engine.adapterKind==='managed'&&['cuda','cpu'].includes(engine.backend)&&run.payload.identity.hardware.platform==='linux'&&g?.kind==='llama.cpp-'+engine.backend,'No independently admitted guard adapter for this engine/backend');
 req(keys(p.guardPolicy,'maxMemoryBytes,minHostReserveBytes,minGpuReserveBytes')&&Number.isSafeInteger(p.guardPolicy.maxMemoryBytes)&&p.guardPolicy.maxMemoryBytes>0&&Number.isSafeInteger(p.guardPolicy.minHostReserveBytes)&&p.guardPolicy.minHostReserveBytes>=2*2**30&&Number.isSafeInteger(p.guardPolicy.minGpuReserveBytes)&&p.guardPolicy.minGpuReserveBytes>=768*2**20&&validQuickGuard(life)&&g.ceilingBytes<=p.guardPolicy.maxMemoryBytes&&g.hostReserveBytes>=p.guardPolicy.minHostReserveBytes&&(engine.backend!=='cuda'||g.gpuReserveBytes>=p.guardPolicy.minGpuReserveBytes),'Actual native lifecycle/guard did not complete within exact policy');
 req(keys(p.engineFingerprint,'executable,libraries')&&hex(p.engineFingerprint.executable)&&Array.isArray(p.engineFingerprint.libraries)&&p.engineFingerprint.libraries.length<=64&&p.engineFingerprint.libraries.every(x=>keys(x,'name,sha256')&&typeof x.name==='string'&&hex(x.sha256))&&engine.buildDigest===stableHash(p.engineFingerprint)&&engine.version===l.engineEvidence?.version,'Actual native mapped engine identity mismatch');
 const mapped=l.engineEvidence?.platformNativeIdentity;
 req(keys(mapped,'state,executableSha256,libraries,sourceDigest')&&mapped.state==='verified'&&mapped.executableSha256===p.engineFingerprint.executable&&same(mapped.libraries,p.engineFingerprint.libraries)&&mapped.sourceDigest===stableHash(p.sourceBefore),'Core actual mapped native executable/library/source proof unavailable or differs');
 req(l.engineObservationRunDigest===stableHash(run)&&l.engineObservationBuildDigest===engine.buildDigest&&l.engineObservationEffectiveDigest===p.identity.configuration.effectiveDigest,'Lifecycle does not bind exact run, engine and effective configuration');
 return g;
}
function aggregateSamples(samples,workload,guard){
 const metrics=absent();
 for(const key of ENGINE_METRICS.filter(k=>!['peakDeviceBytes','peakHostBytes','modelAllocatorPeakBytes','energyJoules','strictCorrectFraction'].includes(k))){
  const observed=samples.map(s=>s.metrics[key]).filter(v=>v!==null);if(!observed.length)continue;req(observed.every(v=>keys(v,'value,method')&&typeof v.value==='number'&&Number.isFinite(v.value)&&v.value>=0&&v.method===observed[0].method),'Inconsistent per-case metric method/evidence');metrics[key]=measure(median(observed.map(v=>v.value)),observed[0].method,observed.length);
 }
 const correct=samples.filter(s=>typeof s.strictCorrect==='boolean');if(correct.length){const passed=correct.filter(s=>s.strictCorrect).length;metrics.strictCorrectFraction={...measure(passed/correct.length,'objective-exact-case-v1',correct.length),numerator:passed,denominator:correct.length};}
 // Whole-session memory scopes are deliberately different. CUDA process VRAM,
 // Linux host RSS and macOS physical footprint are never pooled. Model allocator
 // peak and energy remain unavailable until positive adapter-specific proof.
 if(guard.kind==='llama.cpp-cuda')metrics.peakDeviceBytes=measure(guard.peakGpuProcessBytes,'guarded-device-high-water-v1');
 if(guard.kind==='llama.cpp-metal'&&Number.isSafeInteger(guard.peakPhysicalFootprintBytes)&&guard.peakPhysicalFootprintBytes>0)metrics.peakHostBytes=measure(guard.peakPhysicalFootprintBytes,'guarded-host-physical-footprint-v1');
 if(['llama.cpp-cuda','llama.cpp-cpu'].includes(guard.kind)&&Number.isSafeInteger(guard.peakRssBytes)&&guard.peakRssBytes>0)metrics.peakHostBytes=measure(guard.peakRssBytes,'guarded-host-rss-v1');
 return metrics;
}
export function finalizeEngineObservation({store,run,lifecycle,sourceAfter}){
 const r=ref(store,run,'engine-observation-run-v1'),p=r.payload,l=ref(store,lifecycle,'scheduled-result',p),scope=p;
 req(p.scheduled===true&&safeId(p.scheduleRunId)&&safeId(p.automationIdentity)&&/^sha256:[a-f0-9]{64}$/.test(p.artifactId)&&Array.isArray(l.payload.reportIds)&&l.payload.reportIds.filter(id=>id===r.id).length===1,'Exact engine run lifecycle link unavailable');
 const {engine,artifact,hardware,workload,configuration}=p.identity??{};validateEngineIdentity(engine);validateEngineArtifact(artifact);validateEngineHardware(hardware);validateEngineWorkload(workload);validateEngineConfiguration(configuration);
 req(p.artifactId==='sha256:'+artifact.artifactSha256&&same(hardware,hardwareFromLifecycle(l.payload.hardware)),'Archived model/hardware identity differs');
 req(positiveSourceProof(p.sourceBefore)&&positiveSourceProof(sourceAfter)&&same(p.sourceBefore,sourceAfter)&&workload.runnerSourceDigest===p.sourceBefore.closureDigest,'Exact source closure missing/changed');
 const g=nativeGuard({engine,life:l,run:r});const artifactDigest=artifactProof(store,artifact,p.artifactProof);
 // Native v1 supports only measured inference performance; objective code/agent
 // scoring stays in its existing independently verified protocol. A sample's
 // private output text, prompt, token IDs or actual code cannot be exported.
 req(workload.kind==='inference'&&p.workloadEvidence?.fixtureDigest===workload.fixtureDigest&&p.workloadEvidence?.protocol===workload.protocol&&p.workloadEvidence?.expectedSamples===workload.expectedCases*workload.repetitions&&hex(p.workloadEvidence?.requestRosterDigest)&&p.settingsEvidence?.effectiveDigest===configuration.effectiveDigest&&p.settingsEvidence?.requestedDigest===configuration.requestedDigest&&configuration.effectiveState==='verified','Exact native inference fixture/configuration proof required');
 req(Array.isArray(p.samples)&&p.samples.length>0&&p.samples.length<=workload.expectedCases*workload.repetitions&&p.samples.length<=10000,'No bounded actual sample roster');
 const planned=p.workloadEvidence.plannedRequests,expected=workload.expectedCases*workload.repetitions;req(Array.isArray(planned)&&planned.length===expected&&planned.every((v,i)=>keys(v,'caseIndex,repetition,requestDigest')&&v.caseIndex===Math.floor(i/workload.repetitions)&&v.repetition===i%workload.repetitions&&hex(v.requestDigest))&&p.workloadEvidence.requestRosterDigest===stableHash(planned),'Exact predeclared request roster required');
 const seen=new Set(),requestIds=new Set(),evidenceRows=[],samples=[];
 for(const sampleRef of p.samples){const t=ref(store,sampleRef,'engine-observation-sample-v1',scope),s=t.payload.sample;req(s&&keys(s,'caseIndex,repetition,requestDigest,responseDigest,status,metrics,strictCorrect')&&Number.isSafeInteger(s.caseIndex)&&s.caseIndex>=0&&s.caseIndex<workload.expectedCases&&Number.isSafeInteger(s.repetition)&&s.repetition>=0&&s.repetition<workload.repetitions&&hex(s.requestDigest)&&s.requestDigest===planned[s.caseIndex*workload.repetitions+s.repetition]?.requestDigest&&hex(s.responseDigest)&&s.status==='measured'&&!seen.has(s.caseIndex+':'+s.repetition)&&!requestIds.has(t.id)&&s.strictCorrect===null&&keys(s.metrics,'generationTokensPerSecond,promptTokensPerSecond,ttftMs,firstContentLatencyMs,tokenInterarrivalP50Ms,endToEndOutputTokensPerSecond'),'Invalid exact native inference sample evidence');seen.add(s.caseIndex+':'+s.repetition);requestIds.add(t.id);evidenceRows.push(sampleRef);samples.push(s);}
 const complete=samples.length===expected,outcome={state:complete?'measured':'partial',requestedCases:expected,measuredCases:samples.length,reason:complete?null:'incomplete'},metrics=aggregateSamples(samples,workload,g);
 const evidence={source:'guarded-native-v1',sourceClosureDigest:sourceAfter.closureDigest,artifactProofDigest:artifactDigest,engineProofDigest:stableHash(p.engineFingerprint),hardwareProofDigest:stableHash(l.payload.hardware),settingsProofDigest:stableHash(p.settingsEvidence),workloadProofDigest:stableHash(p.workloadEvidence),lifecycleDigest:stableHash(l),sampleEvidenceDigest:stableHash(evidenceRows),guardDigest:stableHash(g)};
 return completeEngineObservation({schemaVersion:1,kind:'engine-observation-v1',recordedAt:l.at,engine,artifact,hardware,workload,configuration,comparison:p.comparison,outcome,metrics,evidence});
}
export function appendEngineFinalization({store,run,lifecycle,sourceAfter}){
 const observation=finalizeEngineObservation({store,run,lifecycle,sourceAfter});
 const record=envelope('plan',{kind:'engine-observation-finalization-v1',version:1,run,lifecycle,sourceAfter,observation},{id:'engine-observation-'+observation.observationId,at:observation.recordedAt});
 if(store.get(record.id)){req(same(store.get(record.id),record),'Existing engine observation identity collision');return record.id;}
 req(store.add(record)===true&&same(store.get(record.id),record),'Engine observation finalization not durably archived');return record.id;
}
export function exportEngineObservation({store,id}){
 const row=store.get(id);req(row?.schema===1&&row.kind==='plan'&&row.payload?.kind==='engine-observation-finalization-v1'&&row.payload.version===1,'No owned engine observation finalization');const p=row.payload,replayed=finalizeEngineObservation({store,run:p.run,lifecycle:p.lifecycle,sourceAfter:p.sourceAfter});req(same(replayed,p.observation)&&id==='engine-observation-'+replayed.observationId,'Engine observation replay differs');return validateEngineObservation(replayed);
}
// Imported public summaries retain an explicit external role, not an owned
// native observation. Never accepted as a runnable selection or local proof.
export function importExternalEngineObservation({store,observation}){
 validateEngineObservation(observation);const row=envelope('plan',{kind:'engine-observation-external-v1',version:1,observation},{id:'engine-external-'+observation.observationId,at:observation.recordedAt});if(store.get(row.id)){req(same(store.get(row.id),row),'External observation collision');return row.id;}req(store.add(row)===true&&same(store.get(row.id),row),'External observation append failed');return row.id;
}
export function listEngineArchive({store,limit=1000,offset=0,external=false}){
 req(Number.isInteger(limit)&&limit>0&&limit<=1000&&Number.isSafeInteger(offset)&&offset>=0,'Invalid archive page');const kind=external?'engine-observation-external-v1':'engine-observation-finalization-v1';return store.list({kind:'plan',payloadKind:kind,limit,offset}).map(r=>external?validateEngineObservation(r.payload.observation):exportEngineObservation({store,id:r.id}));
}

// Probe/inventory metadata is deliberately a different private record kind.
// Paths, package locations, endpoints, shell output and declaration prose are
// omitted; this never upgrades an installed engine into a measured runtime.
const capabilityKind='engine-capability-evidence-v1';
const safeCapabilityMeta=v=>v===null||typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9 .,_+():-]{0,179}$/.test(v)&&!/(?:sk-|gh[pousr]_|Bearer|AIza|localhost|\.local)/i.test(v);
const safeCapabilityAtom=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}$/.test(v)&&!/(?:sk-|gh[pousr]_|Bearer|AIza|localhost|\.local)/i.test(v);
const canonicalCapabilityArray=a=>Array.isArray(a)&&a.length<=128&&a.every(safeCapabilityAtom)&&same(a,[...new Set(a)].sort());
function validateCapabilityPayload(p){
 req(keys(p,'version,kind,engineId,projectId,adapterKind,availability,identity,capabilities,measurementScope,admissionState')&&p.version===1&&p.kind===capabilityKind&&typeof p.engineId==='string'&&/^[a-z][a-z0-9.-]{0,63}$/.test(p.engineId)&&safeCapabilityAtom(p.engineId)&&p.projectId===p.engineId&&['managed','attached','none'].includes(p.adapterKind)&&['not-observed','installation-hint','probe-verified','probe-failed'].includes(p.availability)&&p.measurementScope==='none-metadata-only'&&['blocked','unverified'].includes(p.admissionState),'Exact engine capability-only metadata required');
 req(keys(p.identity,'version,executableDigest,probeDigest')&&safeCapabilityMeta(p.identity.version)&&[p.identity.executableDigest,p.identity.probeDigest].every(v=>v===null||hex(v)),'Unsafe capability identity');
 req(keys(p.capabilities,'formats,backends,optimizations'),'Invalid capability dimensions');for(const c of Object.values(p.capabilities))req(keys(c,'state,values,evidence')&&['verified','unknown','unsupported'].includes(c.state)&&canonicalCapabilityArray(c.values)&&canonicalCapabilityArray(c.evidence)&&(c.state!=='verified'||c.values.length>0&&c.evidence.length>0),'Unsafe capability dimensions');return p;
}
function verifyCapabilityRow(row){
 req(keys(row,'schema,id,kind,at,payload')&&row.schema===1&&row.kind==='plan'&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))&&new Date(row.at).toISOString()===row.at,'Invalid capability archive envelope');const p=validateCapabilityPayload(row.payload);req(row.id==='engine-capability-'+stableHash({p,recordedAt:row.at}),'Capability archive identity mismatch');return p;
}
export function archiveEngineCapability({store,record,recordedAt=new Date().toISOString()}){
 req(record?.execution?.measurementScope==='none-metadata-only','Exact engine capability-only metadata required');
 const caps={};for(const k of ['formats','backends','optimizations']){const c=record.capabilities?.[k];req(c&&Array.isArray(c.values)&&c.values.length<=128&&Array.isArray(c.evidence)&&c.evidence.length<=128&&[...c.values,...c.evidence].every(safeCapabilityAtom),'Unsafe capability dimensions');caps[k]={state:c.state,values:[...new Set(c.values)].sort(),evidence:[...new Set(c.evidence)].sort()};}
 const p={version:1,kind:capabilityKind,engineId:record.engineId,projectId:record.projectId,adapterKind:record.adapterKind,availability:record.availability,identity:{version:record.identity?.version,executableDigest:record.identity?.executableDigest,probeDigest:record.identity?.probeDigest},capabilities:caps,measurementScope:'none-metadata-only',admissionState:record.admission?.state==='blocked'?'blocked':'unverified'};
 const row=envelope('plan',p,{id:'engine-capability-'+stableHash({p,recordedAt}),at:recordedAt});verifyCapabilityRow(row);if(store.get(row.id)){req(same(store.get(row.id),row),'Capability archive collision');return row.id;}req(store.add(row)===true&&same(store.get(row.id),row),'Capability archive append failed');return row.id;
}
export function listEngineCapabilities({store,limit=1000,offset=0}){req(Number.isInteger(limit)&&limit>0&&limit<=1000&&Number.isSafeInteger(offset)&&offset>=0,'Invalid archive page');return store.list({kind:'plan',payloadKind:capabilityKind,limit,offset}).map(row=>({...verifyCapabilityRow(row),recordedAt:row.at}));}

// Diagnostic evidence uses a distinct reservation/status projection. Merely
// reserving a workload can only produce "untested", never a measured zero.
export function reserveEngineObservation({store,identity,comparison,sourceProof,scope}){
 const {engine,artifact,hardware,workload,configuration}=identity??{};validateEngineIdentity(engine);validateEngineArtifact(artifact);validateEngineHardware(hardware);validateEngineWorkload(workload);validateEngineConfiguration(configuration);req(validSourceProof(sourceProof)&&sourceProof.closureDigest===workload.runnerSourceDigest&&keys(scope,'scheduleRunId,automationIdentity')&&safeId(scope.scheduleRunId)&&safeId(scope.automationIdentity),'Exact source and owned reservation scope required');
 const p={kind:'engine-observation-reservation-v1',version:1,identity,comparison,sourceProof,scheduled:true,scheduleRunId:scope.scheduleRunId,automationIdentity:scope.automationIdentity,artifactId:'sha256:'+artifact.artifactSha256};
 const row=envelope('plan',p);req(store.add(row)===true&&same(store.get(row.id),row),'Engine reservation append unavailable');return {id:row.id,digest:stableHash(row)};
}
export function engineObservationStatus({store,reservation,capability=null,lifecycle=null}){
 req(!(capability&&lifecycle),'One categorical status proof at a time');const r=ref(store,reservation,'engine-observation-reservation-v1'),p=r.payload,{engine,artifact,hardware,workload,configuration}=p.identity;
 req(p.version===1&&validSourceProof(p.sourceProof)&&workload.runnerSourceDigest===p.sourceProof.closureDigest,'Engine reservation source differs');let state='untested',reason='not-measured',source='reservation-v1',lifeDigest=null,guardDigest=null,engineProofDigest=null,recordedAt=r.at;
 if(capability){const c=ref(store,capability,'engine-capability-evidence-v1');verifyCapabilityRow(c);req(c.payload.engineId===engine.engineId&&c.payload.availability==='probe-verified'&&c.payload.measurementScope==='none-metadata-only'&&c.payload.identity.probeDigest!==null&&c.payload.capabilities.formats.state==='unsupported'&&c.payload.capabilities.formats.values.includes(artifact.format)&&c.payload.capabilities.formats.evidence.length>0,'No verified explicit unsupported-format evidence for this reservation');state='unsupported';reason='unsupported';source='capability-probe-v1';engineProofDigest=stableHash(c);recordedAt=c.at;}
 if(lifecycle){const l=ref(store,lifecycle,'scheduled-result',p),g=l.payload.memorySafety;req(l.payload.completed===false&&l.payload.reportIds?.includes(r.id)&&g?.cleanup?.attempted===true&&g.cleanup.confirmed===true&&(g.breach&&typeof g.breach==='object'||typeof l.payload.failure==='string'&&l.payload.failure.length>0),'No exact cleaned failed lifecycle for reservation');state='failed';reason=g.breach?'guard-failed':'infrastructure';source='guarded-native-v1';lifeDigest=stableHash(l);guardDigest=stableHash(g);recordedAt=l.at;}
 const outcome={state,requestedCases:workload.expectedCases*workload.repetitions,measuredCases:0,reason},metrics=Object.fromEntries(ENGINE_METRICS.map(k=>[k,engineUnavailableMetric(reason)])),evidence={source,sourceClosureDigest:p.sourceProof.closureDigest,artifactProofDigest:null,engineProofDigest,hardwareProofDigest:null,settingsProofDigest:null,workloadProofDigest:null,lifecycleDigest:lifeDigest,sampleEvidenceDigest:null,guardDigest};
 return completeEngineObservation({schemaVersion:1,kind:'engine-observation-v1',recordedAt,engine,artifact,hardware,workload,configuration,comparison:p.comparison,outcome,metrics,evidence});
}
export function appendEngineStatus({store,reservation,capability=null,lifecycle=null}){
 const observation=engineObservationStatus({store,reservation,capability,lifecycle});const row=envelope('plan',{kind:'engine-observation-status-v1',version:1,reservation,capability,lifecycle,observation},{id:'engine-status-'+observation.observationId,at:observation.recordedAt});if(store.get(row.id)){req(same(store.get(row.id),row),'Engine status archive collision');return row.id;}req(store.add(row)===true&&same(store.get(row.id),row),'Engine status append failed');return row.id;
}
export function exportEngineStatus({store,id}){
 const r=store.get(id);req(r?.schema===1&&r.kind==='plan'&&r.payload?.kind==='engine-observation-status-v1'&&r.payload.version===1,'No exact engine status record');const p=r.payload,o=engineObservationStatus({store,reservation:p.reservation,capability:p.capability,lifecycle:p.lifecycle});req(same(o,p.observation)&&id==='engine-status-'+o.observationId,'Engine status replay mismatch');return o;
}
export function listEngineStatuses({store,limit=1000,offset=0}){req(Number.isInteger(limit)&&limit>0&&limit<=1000&&Number.isSafeInteger(offset)&&offset>=0,'Invalid archive page');return store.list({kind:'plan',payloadKind:'engine-observation-status-v1',limit,offset}).map(r=>exportEngineStatus({store,id:r.id}));}
