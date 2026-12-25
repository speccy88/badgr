// SPDX-License-Identifier: Apache-2.0
// Bounded deterministic offline research preview. No engine launch, download,
// installation, arbitrary flags, runtime/retention mutation or global hold.
import {stableHash} from './store.js';
import {runScheduled} from './schedule-runner.js';
import {planConfigurations} from './config-research.js';
import {inspectOptimizationPlan} from './engine-optimization-evidence.js';
const GIB=2**30,MIB=2**20,MAX_CANDIDATES=1000,MAX_HISTORY=10000;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),num=x=>Number.isSafeInteger(x)&&x>=0,positive=x=>num(x)&&x>0,finite=x=>typeof x==='number'&&Number.isFinite(x),text=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!/[\u0000-\u001f]/.test(x),keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(','),eq=(a,b)=>stableHash(a??null)===stableHash(b??null);
const req=(ok,m)=>{if(!ok)throw Error(m)};
const range=(x,a,b)=>finite(x)&&x>=a&&x<=b;
const DEFAULTS=Object.freeze({enabled:false,maxMemoryBytes:8*GIB,maxCandidates:4,maxRuntimeMs:600000,maxJobMs:180000,explorationFraction:.25,minScreenQuality:.5,fitPolicy:'safe-fit'});
const preview={previewOnly:true,launchAuthorized:false,downloadAuthorized:false,measured:false};
const settingKeys=Object.keys(DEFAULTS);
function settingsOf(p={}){
 req(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>settingKeys.includes(k)),'invalid-settings');
 const x={...DEFAULTS,...p};if(p.maxJobMs===undefined)x.maxJobMs=Math.min(DEFAULTS.maxJobMs,x.maxRuntimeMs);req(typeof x.enabled==='boolean'&&positive(x.maxMemoryBytes)&&x.maxMemoryBytes>=256*MIB&&x.maxMemoryBytes<=1024*GIB&&num(x.maxCandidates)&&x.maxCandidates>=1&&x.maxCandidates<=12&&num(x.maxRuntimeMs)&&x.maxRuntimeMs>=1000&&x.maxRuntimeMs<=86400000&&num(x.maxJobMs)&&x.maxJobMs>=1000&&x.maxJobMs<=x.maxRuntimeMs&&range(x.explorationFraction,0,1)&&range(x.minScreenQuality,0,1)&&['safe-fit','maximum-capacity'].includes(x.fitPolicy),'invalid-settings');return x;
}
function hardwareOK(h,now,p){
 if(!keys(h,'digest,placement,availableHostBytes,availableDeviceBytes,availableDiskBytes,hostReserveBytes,deviceReserveBytes,observedAt,cleanup')||!hex(h.digest)||!['cuda','metal','cpu'].includes(h.placement)||!num(h.observedAt)||h.observedAt>now||now-h.observedAt>30000||h.cleanup!=='verified-idle'||!positive(h.availableHostBytes)||!num(h.availableDiskBytes)||h.availableDiskBytes<2*GIB||!num(h.hostReserveBytes)||h.hostReserveBytes<(p.fitPolicy==='safe-fit'?2*GIB:GIB)||h.availableHostBytes<h.hostReserveBytes||!num(h.deviceReserveBytes))return false;
 return h.placement==='cuda'?positive(h.availableDeviceBytes)&&h.deviceReserveBytes>=(p.fitPolicy==='safe-fit'?768*MIB:256*MIB):h.availableDeviceBytes===null;
}
const allowedKnobs={contextTokens:x=>num(x)&&x>=128&&x<=131072,gpuLayers:x=>num(x)&&x<=10000,threads:x=>num(x)&&x>=1&&x<=256,batchSize:x=>num(x)&&x>=1&&x<=8192,microbatchSize:x=>num(x)&&x>=1&&x<=8192,cacheTypeK:x=>['f16','f32','q8_0','q4_0','bf16'].includes(x),cacheTypeV:x=>['f16','f32','q8_0','q4_0','bf16'].includes(x),flashAttention:x=>['on','off','auto'].includes(x),maxKvSize:x=>num(x)&&x>=128&&x<=131072,prefillStepSize:x=>num(x)&&x>=1&&x<=8192,noMmap:x=>typeof x==='boolean',splitMode:x=>x==='none',temperature:x=>range(x,0,2),topP:x=>range(x,0,1),topK:x=>num(x)&&x<=200};
const sampling=['temperature','topP','topK'];
function configOK(c,h){
 if(!keys(c,c?.optimizations?.length?'parameters,optimizations,baseline,storage':'parameters,optimizations,baseline')||typeof c.baseline!=='boolean'||!c.parameters||typeof c.parameters!=='object'||Array.isArray(c.parameters)||!positive(c.parameters.contextTokens)||!Object.entries(c.parameters).every(([k,v])=>Object.hasOwn(allowedKnobs,k)&&allowedKnobs[k](v))||!Array.isArray(c.optimizations)||c.optimizations.length>4||new Set(c.optimizations).size!==c.optimizations.length||!eq(c.optimizations,[...c.optimizations].sort())||c.optimizations.some(x=>!['ngram-cache-static','ngram-cache-dynamic'].includes(x))||c.baseline&&c.optimizations.length)return false;
 if(c.optimizations.length){const o=c.optimizations[0],z=c.storage;if(c.optimizations.length!==1||!keys(z,'mode,maxBytes,initialCacheSha256')||!positive(z.maxBytes)||z.maxBytes>128*GIB||z.mode!==o||o==='ngram-cache-static'&&!hex(z.initialCacheSha256)||o==='ngram-cache-dynamic'&&z.initialCacheSha256!==null)return false;}
 const a=c.parameters;if(a.microbatchSize!==undefined&&a.batchSize!==undefined&&a.microbatchSize>a.batchSize)return false;
 // Strict no hybrid/tensor split/host spill, even if an unrelated engine
 // advertises them. Existing owned runtime guard still independently needed.
 if(h.placement==='cpu'&&a.gpuLayers!==undefined&&a.gpuLayers!==0||h.placement!=='cpu'&&a.gpuLayers===0)return false;
 return true;
}
function artifactOK(a){return keys(a,'sha256,revision,format,quantization,weightBytes,metadataDigest')&&hex(a.sha256)&&typeof a.revision==='string'&&/^[a-f0-9]{40,64}$/.test(a.revision)&&['gguf','mlx','ollama','safetensors','exl3','stq'].includes(a.format)&&typeof a.quantization==='string'&&/^[A-Za-z0-9_.+-]{1,48}$/.test(a.quantization)&&positive(a.weightBytes)&&hex(a.metadataDigest)}
function workloadOK(w){
 const fields=w?.stage==='promotion'?'kind,stage,protocol,fixtureDigest,seed,repetitions,maxOutputTokens,comparisonMode,cacheState,warmupTrials,warmupFixtureDigest,runnerSourceDigest,screeningIdentity':'kind,stage,protocol,fixtureDigest,seed,repetitions,maxOutputTokens,comparisonMode,cacheState,warmupTrials,warmupFixtureDigest,runnerSourceDigest';
 return keys(w,fields)&&['inference','quality'].includes(w.kind)&&['screening','promotion'].includes(w.stage)&&typeof w.protocol==='string'&&/^[a-zA-Z0-9._-]{1,80}$/.test(w.protocol)&&hex(w.fixtureDigest)&&num(w.seed)&&num(w.repetitions)&&w.repetitions>=1&&w.repetitions<=64&&num(w.maxOutputTokens)&&w.maxOutputTokens>=1&&w.maxOutputTokens<=8192&&['controlled','best-achievable'].includes(w.comparisonMode)&&['cold','warm','runtime-warmed'].includes(w.cacheState)&&num(w.warmupTrials)&&w.warmupTrials<=16&&hex(w.runnerSourceDigest)&&(w.cacheState==='cold'?w.warmupTrials===0&&w.warmupFixtureDigest===null:w.warmupTrials>=1&&hex(w.warmupFixtureDigest))&&(w.stage==='screening'||hex(w.screeningIdentity));
}
function engineIdentity(r){return r&&typeof r.engineId==='string'&&/^[a-z0-9.-]{1,48}$/.test(r.engineId)&&r.identity&&text(r.identity.version)&&hex(r.identity.executableDigest)&&hex(r.identity.probeDigest)?{engineId:r.engineId,version:r.identity.version,executableDigest:r.identity.executableDigest,probeDigest:r.identity.probeDigest}:null}
function cap(record,key,value){const c=record?.capabilities?.[key];return c?.state==='verified'&&Array.isArray(c.values)&&c.values.length<=128&&c.values.includes(value)&&Array.isArray(c.evidence)&&c.evidence.length>0}
// Benchmark identity includes exact executable/version/probe, physical
// hardware, immutable publisher artifact and typed configuration/workload.
export function candidateIdentity(candidate,record,hardware){
 const c=candidate,e=engineIdentity(record);
 req(c&&e&&c.engineId===e.engineId&&hex(hardware?.digest)&&typeof c.backend==='string'&&/^[a-z0-9.-]{1,48}$/.test(c.backend)&&artifactOK(c.artifact)&&configOK(c.configuration,hardware)&&workloadOK(c.workload),'invalid-candidate-identity');
 const config={parameters:c.configuration.parameters,optimizations:c.configuration.optimizations,...(c.configuration.storage?{storage:c.configuration.storage}:{})};
 const common={schema:'engine-research-identity-v1',hardwareDigest:hardware.digest,engine:e,backend:c.backend,artifact:c.artifact,configuration:config};
 const experimentKey=stableHash(common);
 const workload={...c.workload};delete workload.screeningIdentity;
 const comparison={schema:'engine-research-comparison-v1',hardwareDigest:hardware.digest,artifact:c.artifact,workload,contextTokens:config.parameters.contextTokens,sampling:Object.fromEntries(sampling.map(k=>[k,config.parameters[k]??null]))};
 const controlKey=stableHash({...comparison,engine:e,backend:c.backend});
 const key=stableHash({...common,workload});
 return {key,experimentKey,comparisonKey:stableHash(comparison),controlKey,stage:c.workload.stage,workloadKind:c.workload.kind,baseline:c.configuration.baseline,engine:e,artifactSha256:c.artifact.sha256};
}
function candidateAdmission(c,id,r,h,p,now){
 if(r.adapterKind!=='managed'||r.availability!=='probe-verified'||r.admission?.state!=='unverified')return 'engine-adapter-unverified-or-blocked';
 if(!cap(r,'formats',c.artifact.format)||!cap(r,'backends',c.backend))return 'format-or-backend-unverified';
 if(c.backend!==h.placement)return 'backend-placement-mismatch';
 const special=c.configuration.optimizations;if(special.length&&(r.engineId!=='llama.cpp'||c.configuration.storage.maxBytes>h.availableDiskBytes-2*GIB-200*MIB))return 'ssd-cache-budget-or-adapter-unverified';for(const k of [...Object.keys(c.configuration.parameters).filter(k=>!sampling.includes(k)),...special])if(!cap(r,'optimizations',k))return 'optimization-capability-unverified:'+k;
 const q=c.compatibility;
 if(!keys(q,'state,identityDigest,fit,ownedLocal,watchdog,evidenceDigest,observedAt,estimatedRuntimeMs,optimizationEvidence')||q.state!=='verified'||q.identityDigest!==id.key||q.ownedLocal!==true||q.watchdog!=='verified'||!hex(q.evidenceDigest)||!num(q.observedAt)||q.observedAt>now||now-q.observedAt>30000)return 'compatibility-owned-watchdog-evidence-unverified';
 const opt=inspectOptimizationPlan({candidate:c,engine:r,hardware:h,evidence:q.optimizationEvidence,now});if(!opt.allowed)return opt.reasons[0]??'optimization-evidence-unverified';
 if(!keys(q.fit,'state,requiredMemoryBytes,placement')||q.fit.state!=='fit'||!positive(q.fit.requiredMemoryBytes)||q.fit.requiredMemoryBytes<c.artifact.weightBytes||q.fit.placement!==h.placement)return 'fit-unverified-or-denied';
 const available=h.placement==='cuda'?h.availableDeviceBytes-h.deviceReserveBytes:h.availableHostBytes-h.hostReserveBytes;
 if(q.fit.requiredMemoryBytes>Math.min(p.maxMemoryBytes,available))return 'configured-memory-ceiling-or-reserve';
 if(!positive(q.estimatedRuntimeMs)||q.estimatedRuntimeMs>p.maxJobMs||q.estimatedRuntimeMs>p.maxRuntimeMs)return 'runtime-budget-unverified';
 return null;
}
function historyOK(x){
 if(!x||!hex(x.key)||!hex(x.experimentKey)||!hex(x.comparisonKey)||!hex(x.controlKey)||typeof x.engineId!=='string'||!/^[a-z0-9.-]{1,48}$/.test(x.engineId)||!['screening','promotion'].includes(x.stage)||!['inference','quality'].includes(x.workloadKind)||typeof x.baseline!=='boolean'||!['completed','failed','invalid','interrupted','active','deferred'].includes(x.status)||!num(x.observedAt)||!keys(x.archive,'id,digest,guardDigest,cleanup,comparable')||!text(x.archive.id)||!hex(x.archive.digest)||!hex(x.archive.guardDigest)||!['confirmed','no-child','unknown'].includes(x.archive.cleanup)||typeof x.archive.comparable!=='boolean')return false;
 if(x.status==='completed')return x.archive.cleanup==='confirmed'&&x.archive.comparable===true&&metricsOK(x.metrics,x.workloadKind);
 if(x.metrics!==null||x.archive.comparable!==false)return false;
 if(x.status==='deferred')return x.archive.cleanup==='no-child'&&x.runtimeStarted===false&&num(x.retryAt)&&x.retryAt>=x.observedAt&&hex(x.priorEvidenceDigest);
 return true;
}
function metricsOK(m,kind){return keys(m,'correct,measured,expected,tokensPerSecond,ttftMs,peakMemoryBytes,elapsedMs')&&(kind==='inference'?m.correct===null:num(m.correct)&&m.correct<=m.measured)&&positive(m.measured)&&m.measured===m.expected&&finite(m.tokensPerSecond)&&m.tokensPerSecond>0&&finite(m.ttftMs)&&m.ttftMs>=0&&positive(m.peakMemoryBytes)&&positive(m.elapsedMs);}
const rate=x=>x.workloadKind==='inference'?null:x.metrics.correct/x.metrics.measured;
function goodHistory(history){const count=new Map();for(const x of history)count.set(x.key,(count.get(x.key)??0)+1);return history.filter(x=>x.status==='completed'&&historyOK(x)&&count.get(x.key)===1);}
const qualityOrder=(a,b)=>(rate(b)??0)-(rate(a)??0)||b.metrics.tokensPerSecond-a.metrics.tokensPerSecond||a.metrics.ttftMs-b.metrics.ttftMs||a.metrics.peakMemoryBytes-b.metrics.peakMemoryBytes||a.key.localeCompare(b.key);
function dominates(a,b){if(a.workloadKind!==b.workloadKind)return false;return (rate(a)??0)>=(rate(b)??0)&&a.metrics.tokensPerSecond>=b.metrics.tokensPerSecond&&a.metrics.ttftMs<=b.metrics.ttftMs&&a.metrics.peakMemoryBytes<=b.metrics.peakMemoryBytes&&((rate(a)??0)>(rate(b)??0)||a.metrics.tokensPerSecond>b.metrics.tokensPerSecond||a.metrics.ttftMs<b.metrics.ttftMs||a.metrics.peakMemoryBytes<b.metrics.peakMemoryBytes)}
// Matched workload/hardware/artifact/semantics only. Missing or partial
// observations excluded; no score normalization or statistical claim.
export function enginePareto(history=[]){
 req(Array.isArray(history)&&history.length<=MAX_HISTORY&&history.every(historyOK),'invalid-history');
 const groups=new Map();for(const r of goodHistory(history)){if(!groups.has(r.comparisonKey))groups.set(r.comparisonKey,[]);groups.get(r.comparisonKey).push(r);}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([comparisonKey,rows])=>rows.length>256||new Set(rows.map(r=>r.metrics.expected+':'+r.workloadKind)).size!==1?{comparisonKey,observations:rows.length,status:'comparison-unverified-or-bound-exceeded',frontier:[]}:{comparisonKey,observations:rows.length,status:rows[0].workloadKind==='inference'?'matched-performance-screen-frontier':'matched-observed-frontier',frontier:rows.filter(a=>!rows.some(b=>a.key!==b.key&&dominates(b,a))).sort(qualityOrder).map(r=>({key:r.key,strictRate:rate(r),...r.metrics}))});
}
export function engineRegressions(history=[]){
 req(Array.isArray(history)&&history.length<=MAX_HISTORY&&history.every(historyOK),'invalid-history');
 const rows=goodHistory(history),groups=new Map();for(const r of rows.filter(x=>x.baseline)){if(!groups.has(r.controlKey))groups.set(r.controlKey,[]);groups.get(r.controlKey).push(r);}
 return rows.filter(r=>!r.baseline).sort((a,b)=>a.key.localeCompare(b.key)).map(r=>{
  const base=groups.get(r.controlKey)??[];if(base.length!==1||base[0].metrics.expected!==r.metrics.expected||base[0].workloadKind!==r.workloadKind)return {key:r.key,status:'unmatched-or-ambiguous-control'};
  const b=base[0];return {key:r.key,baselineKey:b.key,status:'matched-observed-delta',strictRateDelta:r.workloadKind==='inference'?null:rate(r)-rate(b),tokensPerSecondRatio:r.metrics.tokensPerSecond/b.metrics.tokensPerSecond,ttftMsDelta:r.metrics.ttftMs-b.metrics.ttftMs,peakMemoryBytesDelta:r.metrics.peakMemoryBytes-b.metrics.peakMemoryBytes,statisticalSignificance:'not-established'};
 });
}
export function planEngineResearch({inventory=[],hardware,candidates=[],history=[],settings={},now=Date.now()}={}){
 const empty=(reason,settings=null)=>({schema:1,reason,settings,decisions:[],selected:[],estimatedRuntimeMs:0,pareto:[],regressions:[],...preview});
 try{
  const p=settingsOf(settings);if(!p.enabled)return empty('opt-in-disabled',p);
  req(num(now)&&Array.isArray(inventory)&&inventory.length<=64&&Array.isArray(candidates)&&candidates.length<=MAX_CANDIDATES&&Array.isArray(history)&&history.length<=MAX_HISTORY,'bounded-input-required');
  if(!hardwareOK(hardware,now,p))return empty('hardware-health-or-cleanup-unverified',p);
  if(!history.every(historyOK)||history.some(x=>x.observedAt>now))return empty('archive-evidence-unverified',p);
  const records=new Map();for(const r of inventory){if(typeof r?.engineId!=='string'||records.has(r.engineId))return empty('ambiguous-engine-inventory',p);records.set(r.engineId,r);}
  const attempts=new Map();for(const row of history){if(!attempts.has(row.key))attempts.set(row.key,[]);attempts.get(row.key).push(row);}
  // More than one distinct record for the same exact workload identity is
  // ambiguous, not a duplicate measured result; no automatic retry.
  const ambiguous=new Set([...attempts].filter(([,rows])=>rows.length>1).map(([key])=>key));
  const measured=goodHistory(history).filter(r=>!ambiguous.has(r.key)),screenByExperiment=new Map(),controls=new Map();
  for(const row of measured){if(row.stage==='screening')screenByExperiment.set(row.key,row);if(row.baseline&&row.stage==='screening'){if(!controls.has(row.controlKey))controls.set(row.controlKey,[]);controls.get(row.controlKey).push(row);}}
  const decisions=[],pool=[],seen=new Set();
  for(const [index,c] of candidates.entries()){
   let id=null;const record=records.get(c?.engineId);
   try{id=candidateIdentity(c,record,hardware);}catch{decisions.push({index,key:null,status:'invalid',reason:'invalid-or-unverified-identity'});continue;}
   const d={index,key:id.key,experimentKey:id.experimentKey,engineId:c.engineId,stage:id.stage,baseline:id.baseline,status:'deferred',reason:null};
   if(seen.has(id.key)){d.status='duplicate';d.reason='duplicate-candidate-identity';decisions.push(d);continue;}seen.add(id.key);
   if(ambiguous.has(id.key)){d.reason='ambiguous-archive-identity';decisions.push(d);continue;}
   const old=attempts.get(id.key)?.[0];
   if(old){
    if(old.experimentKey!==id.experimentKey||old.comparisonKey!==id.comparisonKey||old.controlKey!==id.controlKey||old.stage!==id.stage||old.workloadKind!==id.workloadKind||old.baseline!==id.baseline||old.engineId!==id.engine.engineId){d.reason='archive-scope-conflict';decisions.push(d);continue;}
    if(old.status==='completed'){d.status='already-measured';d.reason='exact-completed-guarded-observation';decisions.push(d);continue;}
    if(old.status!=='deferred'){d.status=old.status==='invalid'?'invalid-prior':old.status==='active'?'active':'failed-prior';d.reason='prior-'+old.status+'-no-automatic-replay';decisions.push(d);continue;}
    if(old.retryAt>now||c.compatibility?.evidenceDigest===old.priorEvidenceDigest){d.reason='prelaunch-deferral-await-fresh-evidence';decisions.push(d);continue;}
   }
   const reason=candidateAdmission(c,id,record,hardware,p,now);if(reason){d.reason=reason;decisions.push(d);continue;}
   let control=null,screen=null;
   if(id.stage==='promotion'){
    screen=screenByExperiment.get(c.workload.screeningIdentity);
    if(!screen||screen.experimentKey!==id.experimentKey){d.reason='exact-screening-proof-required';decisions.push(d);continue;}
    if(screen.workloadKind!=='quality'||id.workloadKind!=='quality'){d.reason='objective-quality-evidence-required-for-promotion';decisions.push(d);continue;}
    if(rate(screen)<p.minScreenQuality){d.reason='screening-below-promotion-threshold';decisions.push(d);continue;}
   }else if(!id.baseline){
    const found=controls.get(id.controlKey)??[];
    if(found.length!==1){d.reason='exact-baseline-screen-required';decisions.push(d);continue;}
    control=found[0];
   }
   d.status='eligible';d.reason=null;decisions.push(d);pool.push({d,id,c,screen,control,exploration:id.stage==='screening'&&id.baseline});
  }
  // Prefer real screen evidence, then bounded novel baselines. No guessed
  // quality/throughput from publisher rank, parameter count or quant label.
  const rank=(a,b)=>(a.screen&&b.screen?qualityOrder(a.screen,b.screen):a.screen?-1:b.screen?1:a.control&&b.control?qualityOrder(a.control,b.control):a.control?-1:b.control?1:0)||b.c.compatibility.fit.requiredMemoryBytes-a.c.compatibility.fit.requiredMemoryBytes||a.id.key.localeCompare(b.id.key);
  // Capacity exploration is not a quality claim. First prefer least-measured
  // engine among verified novel baselines, then round-robin groups.
  const counts=new Map();for(const r of measured.filter(x=>x.baseline&&x.stage==='screening'))counts.set(r.engineId,(counts.get(r.engineId)??0)+1);
  const groups=new Map();for(const x of pool.filter(x=>x.exploration)){const group=groups.get(x.id.engine.engineId)??[];group.push(x);groups.set(x.id.engine.engineId,group);}
  const lanes=[...groups].sort(([a],[b])=>(counts.get(a)??0)-(counts.get(b)??0)||a.localeCompare(b)).map(([,xs])=>xs.sort(rank));
  const explore=[];for(let i=0;lanes.some(x=>i<x.length);i++)for(const lane of lanes)if(lane[i])explore.push(lane[i]);
  const exploit=pool.filter(x=>!x.exploration).sort(rank);
  const selected=[],used=new Set(),explorationSlots=Math.ceil(p.maxCandidates*p.explorationFraction);let spent=0;
  const select=(queue,count)=>{
   let taken=0;
   for(const x of queue){
    if(taken>=count||selected.length>=p.maxCandidates)break;
    if(used.has(x.id.key)||spent+x.c.compatibility.estimatedRuntimeMs>p.maxRuntimeMs)continue;
    used.add(x.id.key);spent+=x.c.compatibility.estimatedRuntimeMs;x.d.status='selected-preview';x.d.reason=x.exploration?'bounded-novel-baseline':x.screen?'guarded-screen-promotion':'bounded-baseline-controlled-optimization';
    selected.push({key:x.id.key,experimentKey:x.id.experimentKey,comparisonKey:x.id.comparisonKey,controlKey:x.id.controlKey,engine:x.id.engine,backend:x.c.backend,artifactSha256:x.id.artifactSha256,stage:x.id.stage,estimatedRuntimeMs:x.c.compatibility.estimatedRuntimeMs,requiredMemoryBytes:x.c.compatibility.fit.requiredMemoryBytes,reason:x.d.reason});taken++;
   }
  };
  select(explore,explorationSlots);select(exploit,p.maxCandidates-explorationSlots);
  select(exploit,p.maxCandidates);select(explore,p.maxCandidates);
  for(const x of pool)if(x.d.status==='eligible'){x.d.status='deferred';x.d.reason='bounded-cycle-budget';}
  return {schema:1,reason:selected.length?'bounded-research-preview':'no-admissible-new-work',settings:p,decisions,selected,estimatedRuntimeMs:spent,pareto:enginePareto(measured),regressions:engineRegressions(measured),...preview};
 }catch(e){return empty(e.message);}
}
// Existing native configuration planner still performs the installed-help
// enum/flag checks and advisory GGUF fit. No generic third-party extrapolation.
export function nativeEngineConfigurationPreview({record,model,hardware,runtime,help,settings}={}){
 if(record?.engineId!=='llama.cpp'||record.adapterKind!=='managed'||record.availability!=='probe-verified'||!engineIdentity(record))return {configurations:[],reason:'native-capability-unverified',...preview};
 try{return {configurations:planConfigurations({model,hardware,runtime,help,settings}).map(x=>({id:x.id,baseline:x.baseline,launchConfig:x.launchConfig,fit:x.fit,eligible:x.eligible})),...preview};}catch{return {configurations:[],reason:'native-planning-unverified',...preview};}
}
// Narrow existing scheduler interface: dry-run only, every decision review,
// never benchmark-local or executable. Existing scheduler semantics unchanged.
export async function previewEngineResearchSchedule({input,home}={}){
 const plan=planEngineResearch(input);
 if(!plan.selected.length)return {...plan,schedulerPreview:null};
 const decisions=plan.selected.map(x=>({id:x.key,decision:'review'}));
 const schedulerPreview=await runScheduled({plan:{schema:1,source:'planned-not-executed',decisions},profile:{id:'engine-research-preview-only-v1'},home,dryRun:true,enabled:false,limits:{maxCandidates:plan.settings.maxCandidates,maxRuntimeMs:plan.settings.maxRuntimeMs,maxJobMs:plan.settings.maxJobMs}});
 return {...plan,schedulerPreview,...preview};
}
